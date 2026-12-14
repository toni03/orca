import type { CommandSpec } from '../discovery/command-spec'
import { CLI_GLOBAL_FLAGS as GLOBAL_FLAGS } from '../../shared/cli/cli-argument-boundary'

export const TEAM_STRUCTURE_COMMAND_SPECS: CommandSpec[] = [
  {
    path: ['team', 'show'],
    summary: 'Show a team with its steps, roles and seats',
    usage: 'orca team show --team <teamId> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'team'],
    notes: ['A team is its Orca id or its name when only one team has it.']
  },
  {
    path: ['team', 'create'],
    summary: 'Create an agent team, empty or from a template',
    usage: 'orca team create --name <text> [--template <development|security|design>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'name', 'template'],
    notes: [
      'A template brings its steps and roles; seats are added afterwards with orca team seat add.'
    ],
    examples: ['orca team create --name Mobile --template development']
  },
  {
    path: ['team', 'update'],
    summary: 'Rename an agent team',
    usage: 'orca team update --team <teamId> --name <text> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'team', 'name']
  },
  {
    path: ['team', 'delete'],
    summary: 'Delete an agent team that has no issue in progress, retiring its seats',
    usage: 'orca team delete --team <teamId> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'team']
  },
  {
    path: ['team', 'step', 'add'],
    summary: 'Add a step to a team',
    usage:
      'orca team step add --team <teamId> --name <text> --role <roleId> [--position <n>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'team', 'name', 'role', 'position'],
    notes: [
      'The role decides whether the step builds or checks; orca team roles lists them.',
      'Without --position the step goes last. Add seats to it with orca team seat add.'
    ],
    examples: [
      'orca team step add --team Development --name "Security review" --role "Security auditor"'
    ]
  },
  {
    path: ['team', 'step', 'update'],
    summary: 'Rename a step, change its role or move it',
    usage:
      'orca team step update --team <teamId> --step <stepId> [--name <text>] [--role <roleId>] [--position <n>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'team', 'step', 'name', 'role', 'position'],
    notes: ['Steps cannot move while the team is working on issues.'],
    examples: ['orca team step update --team Development --step QA --position 3']
  },
  {
    path: ['team', 'step', 'remove'],
    summary: 'Remove a step from a team and retire its seats',
    usage: 'orca team step remove --team <teamId> --step <stepId> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'team', 'step'],
    notes: ['Steps cannot be removed while the team is working on issues.']
  },
  {
    path: ['team', 'seat', 'add'],
    summary: 'Add a seat (one agent) to a team step',
    usage:
      'orca team seat add --team <teamId> --step <stepId> --agent <agent> [--name <text>] [--model <model>] [--effort <level>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'team', 'step', 'agent', 'name', 'model', 'effort'],
    notes: [
      'The agent CLI is its Orca id (claude, codex, gemini…) and cannot change later.',
      'Model and effort are the ids the agent CLI accepts (for example opus and high for Claude), not their display names; leave them out for the agent default.'
    ],
    examples: [
      'orca team seat add --team Development --step Develop --agent claude --name "Dev 2" --model opus'
    ]
  },
  {
    path: ['team', 'seat', 'retire'],
    summary: 'Retire a seat: it leaves its step and takes no more work',
    usage: 'orca team seat retire --seat <seatId> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'seat'],
    notes: ['A step already running on the seat finishes; the seat takes nothing new.']
  },
  {
    path: ['team', 'roles'],
    summary: 'List the agent team roles and the team steps that use them',
    usage: 'orca team roles [--json]',
    allowedFlags: [...GLOBAL_FLAGS]
  },
  {
    path: ['team', 'role', 'show'],
    summary: 'Show a role with its prompt and skills',
    usage: 'orca team role show --role <roleId> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'role'],
    notes: ['A role is its Orca id or its name when only one role has it.']
  },
  {
    path: ['team', 'role', 'create'],
    summary: 'Create an agent team role',
    usage:
      'orca team role create --name <text> --type <build|check> [--prompt <text> | --prompt-file <file>] [--skill <name>]... [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'name', 'type', 'prompt', 'prompt-file', 'skill'],
    repeatableFlags: ['skill'],
    notes: [
      'Build steps edit code in their own worktree; Check steps read and test the Build worktree.'
    ]
  },
  {
    path: ['team', 'role', 'update'],
    summary: 'Change the name, step type, prompt, skills or agent definition of a role',
    usage:
      'orca team role update --role <roleId> [--name <text>] [--type <build|check>] [--prompt <text> | --prompt-file <file>] [--skill <name>]... [--no-skills] [--agent-definition <name> | --no-agent-definition] [--json]',
    allowedFlags: [
      ...GLOBAL_FLAGS,
      'role',
      'name',
      'type',
      'prompt',
      'prompt-file',
      'skill',
      'no-skills',
      'agent-definition',
      'no-agent-definition'
    ],
    repeatableFlags: ['skill'],
    notes: [
      'A new prompt bumps the role version; sessions already running keep the version they started with.',
      '--skill replaces the whole list; --no-skills clears it.',
      '--agent-definition names an installed Claude Code agent (plugin:agent); its instructions head the role prompt for any agent CLI.'
    ],
    examples: ['orca team role update --role Reviewer --prompt-file reviewer.md']
  },
  {
    path: ['team', 'role', 'reset'],
    summary: 'Reset a role copied from a template back to the template',
    usage: 'orca team role reset --role <roleId> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'role']
  },
  {
    path: ['team', 'role', 'delete'],
    summary: 'Delete a role no team step uses',
    usage: 'orca team role delete --role <roleId> [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'role'],
    notes: ['Roles from a template cannot be deleted; reset them instead.']
  },
  {
    path: ['team', 'manager', 'show'],
    summary: 'Show the Manager setup: instructions, skills and starting memory',
    usage: 'orca team manager show [--json]',
    allowedFlags: [...GLOBAL_FLAGS]
  },
  {
    path: ['team', 'manager', 'update'],
    summary: 'Change the Manager setup, the one in Settings › Team › Manager',
    usage:
      'orca team manager update [--instructions <text> | --instructions-file <path>] [--skill <name>... | --no-skills] [--memory <text> | --memory-file <path>] [--json]',
    allowedFlags: [
      ...GLOBAL_FLAGS,
      'instructions',
      'instructions-file',
      'skill',
      'no-skills',
      'memory',
      'memory-file'
    ],
    repeatableFlags: ['skill'],
    notes: [
      'The setup is kept in Orca, not in a bot: saving it rewrites the SOUL.md and the skills of every Manager bot, and new Managers start with it. Their MEMORY.md is never rewritten; the starting memory only goes to new Managers.',
      'Only the parts you pass change. --skill replaces the whole list.',
      'Skills are named in the Manager skill, so plugin skills (plugin:skill) stay versioned in their plugin; Orca template skills are copied into the bot.'
    ],
    examples: [
      'orca team manager update --instructions-file manager-soul.md --skill itg-agent-team:coordinator',
      'orca team manager show --json'
    ]
  },
  {
    path: ['team', 'tell'],
    summary: 'Tell the user something in the Manager Home Chat, from its Team chat',
    usage: 'orca team tell (--text <text> | --text-file <path>) [--manager <bot>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'text', 'text-file', 'manager'],
    notes: [
      'Team updates and worker mail reach a Manager in its Team chat, which the user does not follow. Use this only for what the user must know or decide: it adds a notice to the Home Chat without starting a turn, shows a toast in Orca and alerts paired phones.',
      'From a Manager chat it is that Manager; elsewhere pass --manager when there is more than one.'
    ],
    examples: [
      'orca team tell --text "ENG-12 is ready to merge; ENG-15 needs your call on the API name."'
    ]
  },
  {
    path: ['team', 'summary', 'show'],
    summary: 'Show the summary this Manager keeps on the Team page',
    usage: 'orca team summary show [--manager <bot>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'manager']
  },
  {
    path: ['team', 'summary', 'set'],
    summary: 'Replace the summary this Manager keeps on the Team page',
    usage:
      'orca team summary set (--text <text> | --text-file <path> | --clear) [--manager <bot>] [--json]',
    allowedFlags: [...GLOBAL_FLAGS, 'text', 'text-file', 'clear', 'manager'],
    notes: [
      'Each Manager has its own summary, shown on the Team page under its name and teams: what waits for the user, what is under way and what closed today. Keep it current instead of waiting to be asked.',
      'From a Manager chat it is that Manager; elsewhere pass --manager when there is more than one.'
    ],
    examples: ['orca team summary set --text-file summary.md']
  }
]
