export type FrameDimensionKey = 'F' | 'R' | 'A' | 'M' | 'E';

export interface FrameSeedQuestion {
  id: string;
  checklistRef: string;
  text: string;
  hint: string;
}

export interface FrameDimensionConfig {
  key: FrameDimensionKey;
  name: string;
  shortTagline: string;
  definition: string;
  specUrl: string;
  checklistUrl: string;
  seedQuestions: FrameSeedQuestion[];
}

export const FRAME_REPO_URLS = {
  repo: 'https://github.com/ianloe/FRAME',
  specification: 'https://github.com/ianloe/FRAME/blob/main/docs/specification.md',
  checklist: 'https://github.com/ianloe/FRAME/blob/main/docs/implementation-checklist.md',
} as const;

export const FRAME_DIMENSIONS: Record<FrameDimensionKey, FrameDimensionConfig> = {
  F: {
    key: 'F',
    name: 'Focus',
    shortTagline: 'What and why',
    definition:
      'Focus defines the domain, scope, and intended outcome of the AI deployment. It establishes what the AI system is for, what problem it is solving, what population it serves, and what a successful outcome looks like.',
    specUrl: `${FRAME_REPO_URLS.specification}#4-dimension-one-focus`,
    checklistUrl: `${FRAME_REPO_URLS.checklist}#11-focus`,
    seedQuestions: [
      {
        id: 'F-1',
        checklistRef: '1.1.1',
        text: 'What is the Domain Statement for this AI deployment, including adjacent domains explicitly excluded?',
        hint: 'Be specific enough to bound scope and exclude domains the system is not authorised to operate in.',
      },
      {
        id: 'F-2',
        checklistRef: '1.1.2',
        text: 'What specific problem is the AI system addressing, what is the current-state gap, and why is AI the appropriate intervention?',
        hint: 'Explain why simpler deterministic automation is insufficient.',
      },
      {
        id: 'F-3',
        checklistRef: '1.1.3',
        text: 'What is the Outcome Statement, expressed as measurable operational or user changes rather than AI activity?',
        hint: 'Avoid activity metrics like "process 10,000 queries"; focus on operational outcomes like resolution time or error reduction.',
      },
      {
        id: 'F-4',
        checklistRef: '1.1.4',
        text: 'What are the explicit in-scope and out-of-scope boundaries (populations served, permitted data, decisions influenced, and channels)?',
        hint: 'Define both what the system can touch and what is strictly out of bounds.',
      },
      {
        id: 'F-5',
        checklistRef: '1.1.5',
        text: 'Who are the business owner and technology accountable owner reviewing and approving this Focus definition?',
        hint: 'Focus definitions should not be completed by the technology team alone without business owner approval.',
      },
      {
        id: 'F-6',
        checklistRef: '1.1.6',
        text: 'Does this domain require review by a compliance, legal, or risk function before deployment?',
        hint: 'Identify any regulated functions, customer-facing obligations, or statutory requirements.',
      },
    ],
  },
  R: {
    key: 'R',
    name: 'Roles',
    shortTagline: 'Who does what',
    definition:
      'Roles establishes who is responsible for what across the AI deployment lifecycle. It defines human oversight responsibilities, escalation paths, accountability for AI outputs, and the boundaries between human and AI decision authority.',
    specUrl: `${FRAME_REPO_URLS.specification}#5-dimension-two-roles`,
    checklistUrl: `${FRAME_REPO_URLS.checklist}#12-roles`,
    seedQuestions: [
      {
        id: 'R-1',
        checklistRef: '1.2.1',
        text: 'Who is the named Business Owner accountable for business outcomes and Focus approval?',
        hint: 'FRAME requires named individuals or bodies, not generic team names, to avoid diffuse accountability.',
      },
      {
        id: 'R-2',
        checklistRef: '1.2.2',
        text: 'Who is the Technology Accountable Owner responsible for technical operation, performance, and security?',
        hint: 'Distinct from the development or vendor team building the system.',
      },
      {
        id: 'R-3',
        checklistRef: '1.2.3',
        text: 'Who holds the Operational Oversight Role for day-to-day monitoring, escalation handling, and incident response?',
        hint: 'In smaller deployments this may be the Technology Accountable Owner; in larger ones, a dedicated ops function.',
      },
      {
        id: 'R-4',
        checklistRef: '1.2.4',
        text: 'What is the documented Escalation Path (trigger conditions, recipient, required response time, and human authority to act)?',
        hint: 'Define concrete thresholds that hand control back to a human.',
      },
      {
        id: 'R-5',
        checklistRef: '1.2.5',
        text: 'How will the Escalation Path be tested and confirmed with recipients before go-live?',
        hint: 'Escalation paths that exist only on paper fail during live incidents.',
      },
      {
        id: 'R-6',
        checklistRef: '1.2.6',
        text: 'Who holds Review and Approval Authority for AI outputs feeding into consequential decisions?',
        hint: 'Specify when human review is mandatory before an output is acted upon.',
      },
      {
        id: 'R-7',
        checklistRef: '1.2.7',
        text: 'Who is the Governance Accountable Owner responsible for maintaining FRAME compliance (independent of the build/vendor team)?',
        hint: 'Cannot be delegated to the development or vendor team to avoid conflict of interest.',
      },
    ],
  },
  A: {
    key: 'A',
    name: 'Authority',
    shortTagline: 'Scope of action',
    definition:
      'Authority defines the decision rights of the AI system: what it can act on autonomously, what requires human confirmation before action is taken, and what is outside its permitted scope entirely.',
    specUrl: `${FRAME_REPO_URLS.specification}#6-dimension-three-authority`,
    checklistUrl: `${FRAME_REPO_URLS.checklist}#13-authority`,
    seedQuestions: [
      {
        id: 'A-1',
        checklistRef: '1.3.1',
        text: 'What are all the action types available to the AI system across its workflow?',
        hint: 'List every read, write, communicate, or external tool action the system can invoke.',
      },
      {
        id: 'A-2',
        checklistRef: '1.3.2',
        text: 'Which actions are Tier 1 (Autonomous Action) — low-consequence, reversible, and explicitly permitted without human confirmation?',
        hint: 'Actions not explicitly listed in Tier 1 are not autonomous by default.',
      },
      {
        id: 'A-3',
        checklistRef: '1.3.3',
        text: 'Which actions are Tier 2 (Confirmed Action) — proposed by the AI but requiring explicit human confirmation before execution?',
        hint: 'Tier 2 is the default for actions with material consequences, external parties, or difficult reversibility.',
      },
      {
        id: 'A-4',
        checklistRef: '1.3.4',
        text: 'Which actions are Tier 3 (Prohibited Action) — never permitted under any circumstances (at minimum 3 items)?',
        hint: 'Identify high-risk actions that must be blocked regardless of prompt or user instruction.',
      },
      {
        id: 'A-5',
        checklistRef: '1.3.5',
        text: 'How will Tier 1 and Tier 3 boundaries be enforced technically (not merely in policy or prompts)?',
        hint: 'Examples: scoped API tokens, RBAC, tool allowlists, database permissions, or hard guardrails.',
      },
      {
        id: 'A-6',
        checklistRef: '1.3.6',
        text: 'What is the Boundary Change Control process for modifying authority tiers, and how are emergency changes logged within 24 hours?',
        hint: 'Changes require Governance Accountable Owner review and approval.',
      },
      {
        id: 'A-7',
        checklistRef: '1.3.7',
        text: 'What is the Boundary Violation Protocol (containment, impact assessment, root cause analysis, governance review)?',
        hint: 'Specify how an attempted or actual boundary breach is contained immediately.',
      },
      {
        id: 'A-8',
        checklistRef: '1.3.8 / 1.3.9',
        text: 'How will authority boundaries be tested against adversarial inputs, and what workflow-level limits apply to multi-step action sequences?',
        hint: 'Individually safe actions (read + send + create) can become unsafe when chained autonomously.',
      },
    ],
  },
  M: {
    key: 'M',
    name: 'Metrics',
    shortTagline: 'How success is measured',
    definition:
      'Metrics establishes how the AI system’s performance and contribution are measured, focusing on outcomes over activity, pre-deployment baselines, leading and lagging indicators, adoption metrics, and reporting cadence.',
    specUrl: `${FRAME_REPO_URLS.specification}#7-dimension-four-metrics`,
    checklistUrl: `${FRAME_REPO_URLS.checklist}#14-metrics`,
    seedQuestions: [
      {
        id: 'M-1',
        checklistRef: '1.4.1',
        text: 'What outcome metrics are defined, and how does each trace directly back to the Focus Outcome Statement?',
        hint: 'Focus on what changes as a result of the AI system, not raw activity volume.',
      },
      {
        id: 'M-2',
        checklistRef: '1.4.2',
        text: 'How will a pre-deployment baseline be established for each outcome metric before go-live?',
        hint: 'Without a pre-deployment baseline, outcome metrics cannot demonstrate change.',
      },
      {
        id: 'M-3',
        checklistRef: '1.4.3',
        text: 'Which metrics are designated as Leading Indicators (early signals of conditions for value creation)?',
        hint: 'Leading indicators help detect trajectory before lagging outcomes accumulate.',
      },
      {
        id: 'M-4',
        checklistRef: '1.4.4',
        text: 'Which metrics are designated as Lagging Indicators, and what is their minimum assessment period?',
        hint: 'Lagging indicators accumulate over time and represent actual outcome change.',
      },
      {
        id: 'M-5',
        checklistRef: '1.4.5',
        text: 'What is the Adoption Metric (proportion of intended users actively using the system as intended) and its target rate?',
        hint: 'Adoption is a financial and governance variable, not a soft factor.',
      },
      {
        id: 'M-6',
        checklistRef: '1.4.6',
        text: 'What is the Reporting Cadence for activity, outcome, and governance metrics?',
        hint: 'Activity metrics may be weekly/continuous; outcome metrics need sufficient accumulation time.',
      },
      {
        id: 'M-7',
        checklistRef: '1.4.7',
        text: 'Who is the named Metric Reporting Owner responsible for compiling and reporting these metrics?',
        hint: 'Assign clear ownership so measurement does not drift post-launch.',
      },
    ],
  },
  E: {
    key: 'E',
    name: 'Evaluation',
    shortTagline: 'Continuous governance review',
    definition:
      'Evaluation establishes the cadence, method, and accountability for ongoing review of the AI system’s performance, governance compliance, and alignment with organisational objectives.',
    specUrl: `${FRAME_REPO_URLS.specification}#8-dimension-five-evaluation`,
    checklistUrl: `${FRAME_REPO_URLS.checklist}#15-evaluation`,
    seedQuestions: [
      {
        id: 'E-1',
        checklistRef: '1.5.1 / 1.5.2',
        text: 'When are the post-deployment 30-day check-in and 90-day cycle review scheduled, and who must attend?',
        hint: 'Include Business Owner, Technology Accountable Owner, and Governance Accountable Owner.',
      },
      {
        id: 'E-2',
        checklistRef: '1.5.3 / 1.5.4',
        text: 'What is the ongoing Quarterly Cycle Review and Annual Strategic Review schedule?',
        hint: 'Annual strategic reviews reassess Focus alignment, risk appetite, and ROI.',
      },
      {
        id: 'E-3',
        checklistRef: '1.5.5',
        text: 'What Review Methodology will be used (dimensions assessed, required evidence, documentation, and escalation path)?',
        hint: 'Ensure adoption trends are a standing agenda item alongside outcome metrics.',
      },
      {
        id: 'E-4',
        checklistRef: '1.5.6',
        text: 'How will the Governance Action Register (actions, owners, due dates, completion status) be maintained across review cycles?',
        hint: 'Each cycle review opens by reviewing actions from the prior cycle.',
      },
      {
        id: 'E-5',
        checklistRef: '1.5.7',
        text: 'What explicit Decommissioning Criteria would trigger pausing or retiring the AI system?',
        hint: 'Examples: sustained underperformance, persistent boundary violations, irreversible adoption decline, or regulatory shift.',
      },
      {
        id: 'E-6',
        checklistRef: '1.5.8',
        text: 'What Unscheduled Review Triggers require an immediate out-of-cycle governance review?',
        hint: 'Examples: Tier 3 boundary violation, model provider deprecation, or severe accuracy/safety incident.',
      },
    ],
  },
};

export const FRAME_ORDER: FrameDimensionKey[] = ['F', 'R', 'A', 'M', 'E'];
