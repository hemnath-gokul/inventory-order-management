# Proposed decisions

This file holds **drafts**. When the owner accepts one, add it to [ARCHITECTURE_DECISIONS.md](../../ARCHITECTURE_DECISIONS.md) as the next ADR (ADR-004 is free) and link it here. That file stays the single record of accepted decisions.

| ID | Decision | Status |
|---|---|---|
| SDD-01 | Keep the modular application. Reuse MySQL for session state to avoid a new service. Measure the added lookup cost. | Draft |
| SDD-02 | Prefer a same-origin API proxy. Confirm proxy cookie handling before rollout. | Draft. Needs a Vercel change, see 001 D1 |
| SDD-03 | Revoke individual browser sessions immediately. Changing a password revokes all sessions. Demo stays access-only. | Draft. Add admin resets, see 001 D4 |
| SDD-04 | Use GitHub Spec Kit 1.5.1 for templates and `/speckit-*` commands. | Installed on this branch, awaiting review |

The open questions for feature 001 (D1 to D8) are in [research.md](../../specs/001-refresh-tokens/research.md).

For each accepted decision record the date, rationale, alternatives, consequences and any superseded decision.

## SDD-04: how Spec Kit was added

It was run once from the pinned official release, without installing anything permanently:

```powershell
uvx --python 3.12 --from git+https://github.com/github/spec-kit.git@v1.5.1 specify init --here --force --non-interactive --ignore-agent-tools --integration claude --script py --integration-options="--events false --no-model-invocation"
```

- **Python scripts**, because the default Windows scripts need PowerShell 7.
- **No event hooks**, and the commands run only when a person types them.
- `.specify/` is shared in Git. `.claude/skills/` is ignored by this repository, so each developer runs the command once per clone. It resets files that Spec Kit manages, so check `git diff` afterwards, especially the constitution.
- Spec Kit asks for Python 3.11 or newer. The two scripts tried here also ran on 3.10.
