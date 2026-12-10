---
trigger: always_on
description: Mandatory Zapline skill workflow and routing rules
---

# Mandatory Skill Workflow

1. **Read rules & skills BEFORE project files** to save tokens.
2. **Task orchestration**: Use `ruflo` (`swarm-orchestration`) at every start to distribute tasks and loop until the goal is met.
3. **Explanations**: Follow `caveman`, `i-have-adhd`, and `understand` / `understand-explain` (`Understand-Anything`).
4. **Design**: Follow `astryx` for design systems and `modern-web-guidance` before designing.
5. **Charts**: Use `lightweight-charts` and `OpenBB` skills.
6. **Custom tools**: Use `univer-*` (`univer-plugin-dev`, `build-with-univer`, etc.).
7. **Visuals & HTML**: Use `archify` and `visual-explainer` (including rich HTML generation).
8. **Security gate**: Always run `open-code-review` after any frontend, backend, DB, Redis, chart, or tool change.
