# ECAD Forge 1.17.33

Links to public GitHub projects can now start loading project files while
the browser downloads the rest of the viewer. For a link to a KiCad board,
the project file, the board and its models can start arriving before the
interface is ready.

- The viewer picks up the original request once, including the selected
  drawing, view and Git revision. A different page address starts a fresh load.
- The existing transfer limits and recovery steps still apply to app files.
  GitHub API limits still allow direct downloads of STEP companions.
- Local files, demos and GitLab links keep their usual loading path.
