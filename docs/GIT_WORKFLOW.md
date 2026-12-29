# Git and contribution workflow

Use this workflow for project changes, including solo work. Pull requests provide a review point and run the same checks before changes reach `main`.

## Branches

- Keep branches short-lived and focused on one change.
- Branch from an up-to-date `main`; do not commit directly to `main`.
- Use a descriptive prefix and kebab-case name:
  - `feat/add-app-health-check`
  - `fix/compose-image-reference`
  - `docs/clarify-aws-setup`
  - `chore/update-pre-commit-hooks`
- Open a pull request against `main` when the work is ready for review. Draft pull requests are useful for early feedback.
- Delete the branch after merging.

## Commit messages

Use the Conventional Commits format:

```text
<type>(optional-scope): <short imperative description>
```

Common types:

- `feat`: user-visible capability
- `fix`: bug fix
- `docs`: documentation only
- `test`: tests
- `refactor`: behavior-preserving code change
- `build`: build system or dependency change
- `ci`: continuous integration changes
- `chore`: maintenance work

Examples:

```text
docs: describe the current EC2 deployment
fix(terraform): restrict SSH ingress to one IPv4 address
ci: prevent image publishing from pull requests
```

Use `!` to mark a breaking change and explain it in the commit body, for example `feat(api)!: change the readiness endpoint response`.

## Pull requests

1. Keep the change focused and explain the problem and solution in the PR description.
2. Run the relevant local checks from the root `Makefile` and record results. Run `make test-vm-isolation` for VM boundary changes. For tracker work, include the roadmap task ID, milestone and relevant tracker test results.
3. For infrastructure changes, explain expected resource/cost impact and include a reviewed plan when appropriate. Never include secrets, populated variable files, Terraform state, or saved plans in the PR.
4. Complete the checklist in the [pull request template](../.github/PULL_REQUEST_TEMPLATE.md).
5. For frontend or UI/UX changes, include a before-and-after comparison in the PR description. Capture the same workflow on the base branch and on the PR branch using synthetic data and matching display settings. Embed both screenshots or attach recordings for interactive behavior. Include any affected mobile layout, theme or Arabic RTL flow. For an example, see [PR #12](https://github.com/zeyadwaleed03/Qaddem_AI_job_tracker/pull/12).
6. Wait for the PR checks to pass before merging. The current workflow checks are **Pre-commit Checks** and **Build Docker Image**.
7. Prefer squash merging to keep `main` history focused. Delete the branch after merge.

For solo contributions, a separate human approval may not be practical. The PR, self-review, and required CI checks still provide a deliberate checkpoint.

## Recommended `main` branch protection

Configure these rules in the GitHub repository settings; documentation in this repository does not enable them automatically:

- Require changes to enter through a pull request; do not allow direct pushes.
- Require the **Pre-commit Checks** and **Build Docker Image** status checks before merge.
- Block force pushes and branch deletion.
- Do not require an approval count that prevents solo contributions. If collaborators join, revisit the approval requirement.
- Optionally require linear history if squash merging is the team's chosen merge strategy.

GitHub may list required status checks only after they have completed at least once. Confirm the exact check names in the repository's branch protection settings before saving the rules.
