# Contributing

A small example of a real failure is especially useful. Start with a
[report](https://github.com/AstraVanX/astra-verify/issues/new/choose) or a pull request that explains the user action,
what you expected and what you observed. Write in English or Chinese.

- Use a fictional fixture that you have the rights to share. Include versions
  and the shortest command that reproduces it. Leave out account identifiers,
  absolute paths, URLs with parameters, credentials and private content.
- Run the checks in the README. Include a failing and a working case for a
  behavior change. Make changes in the source files and rebuild the lab.
- Keep generated releases, dependencies and local reports out of commits.
  Do not add tracking, uploads or real external actions to examples.
- Contributions are under the repository's [MIT license](LICENSE).

## Propose a check

Search the [guide](https://astravanx.github.io/astra-verify/checks.html) first.
If an existing check covers the same trigger and outcome, improve that entry
and keep its ID. For a new case, describe the starting state, the action and
an observable outcome in both languages in the [catalog](skills/website-regression/assets/catalog.json).
Choose a topic and the evidence required. It is fine to propose a case in
one language in an issue. Remove private details before posting.

Use a browser signal only when a real observation narrows the investigation.
Test it with a failure, a working example and a legitimate look-alike.
Keep page text and selectors out of reports. Update matching tests, rebuild
with `node tools/build-checks.mjs` and exercise search and Markdown export.

请尽量提供一对可公开的小样本，一个能复现问题，一个体现预期效果。
可以用中文说明。请在提交前移除个人路径、凭据、账号及客户内容。已有相同触发条件与预期结果时，请沿用原编号补充。如果检查需要人工判断，请说清要观察什么。
