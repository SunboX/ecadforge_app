# Sound acceptance

- Expose the speaker on the start page and in the viewer. The translated
  controls work with keyboard, mouse and touch. Escape returns focus to the
  speaker. Leaving the controls closes the panel.
- Start at 35% for interface sounds. Start with ambience off and its level at
  30%. Opening a page by itself must neither play nor fetch audio.
- Let users hear a preview and set either channel to zero. Muting all sound
  stops current and pending playback and preserves each channel's settings.
- Give distinct feedback for a press, switch on and off, a new view, a project
  opening successfully, a notice and an error. Keep progress, hover, redraws
  and repeated update checks silent. Keep all visual messages.
- Play at most one ambient loop while the page is visible. Silence hidden
  pages and discard pending effects on hide.
- Persist choices in browser storage across projects and visits, including
  changes made in other tabs. Support blocked storage within the current page.
- Keep the viewer operational without Web Audio or an audio download.
  Use only same-origin release assets and never send project data for sound.
