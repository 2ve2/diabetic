# Contributing to DiabStep AI

Thank you for helping. DiabStep touches people's health, so contributions follow one rule above all others: **discuss first, build second.**

## How work gets picked

1. **Maintainer tasks:** the maintainer posts the work that is open for contributors as issues labelled [help wanted](https://github.com/2ve2/diabetic/labels/help%20wanted) or [good first issue](https://github.com/2ve2/diabetic/labels/good%20first%20issue). Comment on one to say you are taking it, and wait for a reply before you start. That way two people don't build the same thing.
2. **Your own idea:** a new feature, a design change, a different model or dataset, or a new dependency.
   - Open a **Proposal** issue first. Explain what you want to change, why, and how you plan to do it.
   - Then wait. The maintainer either approves it (label [approved](https://github.com/2ve2/diabetic/labels/approved)) or declines it with a reason.
   - Don't write code for an idea that is still a proposal. It may be declined.
3. **Bugs:** open a **Bug report** with the steps to reproduce it. A fix follows once the issue is marked `approved`.

**Every pull request must link an issue labelled `approved`.** Pull requests without one are closed, however good the code is. This keeps the project focused and saves your time.

## Making the change

- **Branch:** fork the repository and work on a branch, not on `main`.
- **Setup:** follow [README → Getting started](README.md#getting-started). [AGENTS.md](AGENTS.md) describes the layout, commands, API and project rules.
- **Commit messages:** use [Conventional Commits](https://www.conventionalcommits.org/), for example `feat(mobile): …`, `fix(server): …` or `docs: …`. CI checks every commit subject.
- **Run the checks** before you push. They are the same ones CI runs:

  ```sh
  # server
  cd server
  pytest

  # app
  cd ../mobile
  bunx tsc --noEmit
  bunx tsc -p tsconfig.bun.json
  bunx expo lint
  bun test
  ```

- **Training changes:** edit `training/diabstep_v4.py` and regenerate the notebook with `training/build_notebook.py`. Never edit the `.ipynb` by hand. Don't attach training results you ran on your own data unless the proposal asked for them.
- **Pull request:** fill in the template, link the approved issue and describe how you tested the change. The maintainer reviews every pull request, and CI must pass. For outside contributors, CI only starts after the maintainer approves the run.

## Project rules you must keep

- **Not a medical device.**
  - No change may make the app sound like it diagnoses anything.
  - Every result screen keeps the disclaimer.
- **Privacy:**
  - The server never stores or logs images.
  - The check history stays on the phone.
  - Photos of real people never go into the repository, issues or pull requests. Use synthetic or openly licensed images for tests.
- **Language:** code, comments, commits and docs are in English. All user-facing app text is Arabic and lives in `mobile/src/lib/strings.ts`.
- **Thresholds and result labels** come only from `thresholds.json`.
- **Dependencies:** a new dependency needs a reason in the proposal. App packages are installed with `bunx @expo/agent-cli install`, so they match the Expo SDK.

## Licensing of contributions

- **Code:** the code is under the [Apache License 2.0](LICENSE). Under its section 5, anything you submit is licensed under the same terms. You don't sign a separate agreement. Contributions offered under any other terms are not accepted.
- **Patents:** you also grant users a licence to any patents you hold that your contribution needs (section 3).
- **Copyright:** you keep the copyright on your contribution.
- **Your right to submit:** only submit work you have the right to submit. Don't paste code from projects whose licence is incompatible with Apache 2.0.
- **Data and model changes:** these have extra conditions, because the trained model is non-commercial ([MODEL_LICENSE.md](MODEL_LICENSE.md)).
  - Any new dataset must have its licence and source documented in the proposal.
  - It must allow use for training.
  - It must not contain identifiable patient information.

## Conduct

- **Be respectful and patient.** The maintainer decides what goes into the project and explains declined proposals.
- **Security:** report security or privacy problems privately. See [SECURITY.md](SECURITY.md). Don't open a public issue for them.
