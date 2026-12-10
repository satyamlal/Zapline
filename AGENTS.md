# Zapline Agent Rules & Mandatory Skill Workflow

**STRICT ENFORCEMENT — READ THIS FIRST BEFORE READING ANY PROJECT FILES.**

## 0. Startup & Token-Saving Protocol
1. **Read these rules and the relevant `SKILL.md` files FIRST** before reading any project source files (`client/`, `server/`, etc.) to prevent token wastage.
2. **Task Orchestration (`ruflo`)**: At the start of every task, read and use the **`ruflo`** skill (`.agents/skills/ruflo/SKILL.md` and `swarm-orchestration`) to distribute subtasks and loop until the goal is met.

## 1. Mandatory Skill Routing by Task Type

| Task / Trigger | Mandatory Skill(s) | Skill Path (`.agents/skills/...`) |
| :--- | :--- | :--- |
| **Starting any task / multi-step work** | `ruflo`, `swarm-orchestration`, `sparc-methodology` | `ruflo/SKILL.md` |
| **Explaining anything** | `caveman`, `i-have-adhd`, `understand`, `understand-explain` | `caveman/SKILL.md`, `i-have-adhd/SKILL.md`, `understand/SKILL.md`, `understand-explain/SKILL.md` |
| **Visual explanations & rich HTML pages** | `archify`, `visual-explainer` | `archify/SKILL.md`, `visual-explainer/SKILL.md` |
| **Design systems** | `astryx` | `astryx/SKILL.md` |
| **Designing UI / web architecture** | `modern-web-guidance` | `modern-web-guidance/SKILL.md` |
| **Charts & market data** | `lightweight-charts`, `lightweight-charts-plugin-authoring`, `use-openbb-cli`, `work-with-server`, `build-workspace-app` | `lightweight-charts/SKILL.md`, `use-openbb-cli/SKILL.md` |
| **Creating custom tools / plugins** | `univer-plugin-dev`, `univer-integrate`, `build-with-univer`, `univer-cli`, `univer-node-backend` | `univer-plugin-dev/SKILL.md`, `build-with-univer/SKILL.md` |
| **Security & code review (ALWAYS after edits)** | `open-code-review`, `open-code-review-delegate` | `open-code-review/SKILL.md`, `open-code-review-delegate/SKILL.md` |

## 2. Non-Negotiable Rules
1. **Explanations**: Every time you explain anything, follow **`caveman`** (ultra-concise, zero fluff), **`i-have-adhd`** (scannable, structured, TL;DR-first), and **`Understand-Anything`** (`understand` / `understand-explain`).
2. **Design Systems**: Always follow **`astryx`** for design system tokens, components, and consistency.
3. **Web Design**: Always read and follow **`modern-web-guidance`** before starting any UI/web design work.
4. **Charts**: Always use **`lightweight-charts`** and **`OpenBB`** skills for building or modifying charts and financial data feeds.
5. **Custom Tools**: Always read and use the **`univer-*`** (`univer-dev`) skills when creating custom tools.
6. **Visuals & Rich HTML**: Always use **`archify`** and **`visual-explainer`** when explaining anything visually, and use **`visual-explainer`** to generate rich, self-contained HTML pages when needed.
7. **Security Testing (Mandatory Gate)**: Every time you make changes to the **frontend, backend, DB, Redis, charts, or tools**, you MUST test security and review the diff using **`open-code-review`** (and `open-code-review-delegate`) before finishing.

## 3. Universal Skill & Rule Location (All Agents)
All agents (Antigravity, Claude, Codex, Qwen, Grok, Cursor, OpenCode) share one single source:
- Skills: `.agents/skills/<skill-name>/SKILL.md`
- Rules: [AGENTS.md](AGENTS.md) and `.agents/rules/skills-workflow.md`
