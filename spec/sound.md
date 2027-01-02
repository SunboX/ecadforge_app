# Sound acceptance

- Expose the speaker on the start page and in the viewer. The translated
  controls work with keyboard, mouse and touch. Escape returns focus to the
  speaker. Leaving the controls closes the panel.
- Start at 35% for interface sounds. Start with ambience off and its level at
  30%. Opening a page by itself must neither play nor fetch audio.
- Let users hear a preview and set either channel to zero. Muting all sound
  stops current and pending playback and preserves each channel's settings.
- Give distinct feedback for a press, switch on and off, a new view, a project
  opening successfully, a notice and an error. Keep all visual messages.
- After activation, play one quiet tick when the mouse enters a clickable
  control or drawing target. Share the target across text, icons and labels,
  schematic shapes of the same symbol or net, and each clickable 3D region.
  Ignore dragging, touch, disabled controls and redraws under a still pointer.
  Rate-limit rapid entries without dropping clicks or messages.
- Distinguish net and component hover from each other and from ordinary
  controls. Give each object type a separate selection confirmation in
  the schematic, PCB and sidebar. Match the component cues in the 3D
  viewer. Avoid duplicate generic button cues on selection. A measurement
  endpoint has its own tap even when placed over a component.
- While loading, share one quiet electronic ticking loop on the interface
  channel. Cover file scans, imports, preview and viewer spinners, 3D models,
  external worksheets and exports. Keep at least six distinct ticks per
  second with subtle variation and no acceleration or rising pitch.
  Overlapping indicators and changes to the percentage must not restart it.
  Crossing one or more 5% boundaries briefly accents the running loop at
  most once per 160 ms. Repeated percentages add no accents. Stop on
  completion, failure or cancellation. A late download must never revive
  a closed indicator.
- Label the independent background channel **Ambience** in English and
  **Atmosphäre** in German. All new cues follow the interface level.
- Play at most one ambient loop while the page is visible. Silence hidden
  pages and discard pending effects on hide.
- Persist choices in browser storage across projects and visits, including
  changes made in other tabs. Support blocked storage within the current page.
- Keep the viewer operational without Web Audio or an audio download.
  Use only same-origin release assets and never send project data for sound.
