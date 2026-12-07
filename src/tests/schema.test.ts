import { describe, expect, it } from 'vitest';
import {
  AssessmentMigrationError,
  CURRENT_SCHEMA_VERSION,
  createEmptyAssessment,
  migrateAssessment,
} from '../schema/assessment';
import { FRAME_DIMENSIONS, FRAME_ORDER } from '../config/frame';
import { ExtractRequestSchema } from '../prompts/extract';
import { RisksRequestSchema } from '../prompts/risks';

describe('Assessment schema, bounds & migration', () => {
  it('creates a valid v1 empty assessment with seeded FRAME questions', () => {
    const empty = createEmptyAssessment();
    expect(empty.schemaVersion).toBe(CURRENT_SCHEMA_VERSION);
    for (const key of FRAME_ORDER) {
      expect(empty.frame[key].questions.length).toBe(FRAME_DIMENSIONS[key].seedQuestions.length);
      expect(empty.frame[key].completeness).toBe(0);
    }
    expect(migrateAssessment(empty)).toEqual(empty);
  });

  it('migrates legacy v0/unversioned assessment to v1 safely', () => {
    const empty = createEmptyAssessment();
    const legacy: Record<string, unknown> = { ...empty, schemaVersion: 0 };
    legacy.history = { stage: 'fit', completedStages: ['start', 'extract'] };
    const migrated = migrateAssessment(legacy);
    expect(migrated.schemaVersion).toBe(1);
    expect(migrated.history.stage).toBe('fit');
    expect(migrated.history.staleStages).toEqual([]);
  });

  it('rejects unsupported future schemaVersion', () => {
    const empty = createEmptyAssessment();
    const future = { ...empty, schemaVersion: 99 };
    expect(() => migrateAssessment(future)).toThrow(AssessmentMigrationError);
  });

  it('rejects tampered payloads, unknown keys (.strict), and oversized strings/arrays', () => {
    expect(() => migrateAssessment(null)).toThrow(AssessmentMigrationError);
    expect(() => migrateAssessment('not an object')).toThrow(AssessmentMigrationError);

    const unknownKey = { ...createEmptyAssessment(), injectedAdmin: true };
    expect(() => migrateAssessment(unknownKey)).toThrow(AssessmentMigrationError);

    const oversizedTitle = createEmptyAssessment();
    oversizedTitle.meta.title = 'A'.repeat(201);
    expect(() => migrateAssessment(oversizedTitle)).toThrow(AssessmentMigrationError);

    const oversizedArray = createEmptyAssessment();
    oversizedArray.input.extractedFacts.constraints = Array.from({ length: 41 }, (_, i) => `c-${i}`);
    expect(() => migrateAssessment(oversizedArray)).toThrow(AssessmentMigrationError);

    expect(ExtractRequestSchema.safeParse({ rawText: 'X'.repeat(95_001) }).success).toBe(false);
    expect(
      RisksRequestSchema.safeParse({
        rawText: 'hello',
        extractedFacts: createEmptyAssessment().input.extractedFacts,
        fitVerdict: 'V'.repeat(201),
        fitDimensions: [],
      }).success
    ).toBe(false);
  });
});
