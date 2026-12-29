# WebMCP

ECAD Forge checks the document's permissions policy before starting WebMCP.
When the browser lists `tools` as a supported feature and explicitly denies it,
the app skips both registration and the fallback. Browsers that cannot report
the policy still get a chance to register. If the object API rejects access with
`NotAllowedError` before any tool succeeds, the app stops and reports one
`webmcp_unavailable` event. Other registration errors affect only the rejected
tool and remain visible as `webmcp_tool_registration_failed`.

ECAD Forge registers loaded-design inspection tools and an explicit feedback
tool directly through a working `document.modelContext`. The browser controls
native descriptors, tool discovery, execution arguments and cancellation.
When the native API is absent, ECAD Forge loads `@mcp-b/global` as a fallback.
Only that fallback installs MCP-B tab and iframe transports, configured for
the current page origin. The tools query only designs loaded in the session.

The production app shell includes the Chrome WebMCP origin-trial token for
`https://ecadforge.app/`, valid through March 30, 2027, subject to Chrome's
trial milestone limit. The local Express server and generated Apache deploy
artifact set `Origin-Agent-Cluster: ?1` and `Permissions-Policy: tools=(self)`.
Browsers that enforce this registration policy allow same-origin documents
and require delegation for cross-origin frames. A policy for tool composition
alone does not determine whether a document can register its own tools.
The package runtime is configured before import with same-origin tab and iframe
transport allowlists, avoiding the package default wildcard origin policy.

## Privacy Model

WebMCP tools use derived session metadata from `AppState`. They do not upload
files, read local paths, scan folders, fetch remote resources, expose browser
file handles, or return raw file contents.

Design selectors refer only to loaded documents. A selector can be omitted,
`active`, a loaded document id, an exact loaded file name, or an unambiguous
loaded file base name.

ECAD Forge owns runtime configuration, tool registration, session snapshot
lookup, source-format dispatch, bounded response shaping, loaded-session
review, design audit, BOM lookup, component metadata search, focused net and
diagnostic inspection, pin summaries, BOM-to-PCB comparison, and
schematic-to-PCB cross-reference summaries. It also owns compact PCB placement,
PCB net, design-rule, board summary, and fabrication-readiness inspection.
Netlist extraction, regex validation, component grouping, and connectivity
traversal are delegated to the Altium and KiCad toolkit query APIs for the
selected loaded document.

Inspection tool descriptors use the current object-form WebMCP API with an
`execute` function. They include `readOnlyHint: true`,
`consequentialHint: false`, and `untrustedContentHint: true` annotations because
the tools only inspect loaded ECAD data and do not perform consequential actions.
Runtime selection completes before registration. The app awaits each browser
or package promise before counting a registration as successful.
Repeated starts in the same model context share pending and successful
object-form registrations, even across module URLs. The existing handles call
the current session's handlers. Only names published by this app are reused.
A later start retries rejected names and leaves other providers' tools alone.
The loader remembers which contexts use MCP-B so a repeated start preserves
the bridge's result format. Each new context gets its own catalog.
Older positional browser APIs remain supported when exposed through
`document.modelContext` and receive MCP-style JSON text content.

Current object-form `execute(input, { signal })` callbacks keep the browser
execution options separate from JSON tool input and forward the genuine
`AbortSignal` through the registry and loaded-design service. A signal that is
already aborted stops both app-owned inspection and toolkit-backed queries
before synchronous work starts. Existing callers without execution options and
legacy positional registrations retain their prior behavior. Synchronous
queries do not claim mid-loop interruption after execution has started.

### September 2026 browser compatibility

Chrome's preview notices announced object-valued `RegisteredTool.inputSchema`
again in 155.0.8051.0, optional object arguments for `executeTool()` in
155.0.8052.0, and `consequentialHint` in 154.0.8017.0. The corresponding upstream
changes are [schema objects](https://github.com/webmachinelearning/webmcp/pull/241),
[execution objects](https://github.com/webmachinelearning/webmcp/pull/246),
[execution validation](https://github.com/webmachinelearning/webmcp/pull/251),
and [consequential actions](https://github.com/webmachinelearning/webmcp/issues/176).

The app is a tool provider: it supplies object schemas and receives parsed
objects in `execute`; it does not call `getTools()` or `executeTool()` itself.
Native clients should use their browser's discovery and invocation contract.
The loader leaves an existing context untouched instead of replacing it with a
bridge that can serialize inputs or discard newer annotations and callback options.

### November 2026 browser compatibility

The app supplies [output schemas](https://github.com/webmachinelearning/webmcp/pull/254)
to native registration in Chrome 159 and later. The schemas describe the
existing successful results and returned errors. Agents can validate the
parsed JSON returned by `executeTool()` when a schema is available.

Chrome 160 [returns `Tool` objects](https://github.com/webmachinelearning/webmcp/pull/348)
from `getTools()`. Keep the actual discovered object for `executeTool()` and
read its metadata explicitly. Use `tool.source ?? tool.window` if the client
also supports earlier preview builds. Treat missing schemas or annotations as
nullish, and do not spread, clone, or serialize the discovered object.

`@mcp-b/global` 6.2 supplies the fallback runtime for browsers without native
registration. It uses the packaged W3C polyfill and keeps same-origin MCP tab
and iframe transports, including MCP request cancellation. On this path,
object result schemas are published through MCP `tools/list`. The bridge's
browser-style `getTools()` mirror does not expose those output schemas. The
native `list_designs` result is an array, which the MCP bridge sends as JSON
text because MCP structured results require an object.

The bundle also turns HTML forms with tool attributes into tools. It searches
the whole page for them after every change, which took longer than drawing a
board. ECAD Forge describes all of its tools in code, so `WebMcpRuntimeLoader`
starts the bundle without this search. A form with tool attributes is not
registered on the fallback path.

The ECAD libraries do not own browser WebMCP registration or invocation.
The loaded-design lookups accept declared net labels alongside their canonical
CircuitJSON names. Altium's CircuitJSON conversion retains native schematic
pin owners and net memberships for the app's connectivity and comparison tools.
Loaded-project validation also identified a separate query-boundary issue:
Altium Toolkit 1.4.18 and KiCad Toolkit 1.3.6 now resolve their explicitly
retained native model before loaded-design queries. This restores design names,
net lists, component pins, and traversal for the canonical envelopes produced
by the app's parser options, without changing public query signatures or
adding legacy properties to canonical documents.

## Analytics

The production app records provider callback observations through the existing
Analytics collector. A bounded in-memory queue retains at most 100 sanitized
WebMCP events while the tracker loads, flushing in order once it is available.
Local/private development origins do not load the production tracker. Blocking
analytics or tracker failures never change a tool result or exception.

- `webmcp_available` / `webmcp_unavailable`: runtime and registration outcome,
  including native/fallback source and registered/failed counts.
- `webmcp_tool_registration_failed`: failed method registration.
- `webmcp_tool_started` / `webmcp_tool_called`: correlated invocation and
  completion, including success, returned error, exception, or cancellation.

Events contain method, API form, runtime source, app version, duration, coarse
query options (compact/default, pagination, selector mode, filter/limit presence,
DNS inclusion), document count, and immediate result-list count/shape. Error
text is classified locally into bounded categories. A random page-lifetime UUID
and invocation sequence correlate starts/completions and observed workflows;
the UUID is never persisted in browser storage. No arguments, results, loaded
design/file names, paths, URLs, net names, component identifiers or raw errors
are included in automatic WebMCP properties. The shared tracker still collects
its existing site/browser/device metadata.

The Analytics **WebMCP** section follows the selected site and date range. It
shows method usage/outcomes/latency, runtime and version breakdowns, query
patterns, frequent failures, transitions, and feedback. A start without a
completion is **uncompleted**, not proof of a crash. Calls rejected by browser
schema validation before the provider callback, discovery attempts, blocked
analytics, and agent-side failures are not visible. Timing measures the provider
handler, not end-to-end model response time. Client events are observations, not
a trusted audit trail.

WebMCP does not supply authenticated agent identity to these callbacks; the
report does not label calls as ChatGPT. Browser/crawler/referrer attribution is
separate evidence. Historical rows lack the new dimensions, and releases before
1.13.43 incorrectly counted returned `{ error }` responses as successes. Old
error rates therefore cannot be corrected retrospectively.

### Agent feature requests and problem reports

The persistent **Request support** header link opens the public
[GitHub issue tracker](https://github.com/SunboX/ecadforge_app/issues).
Agents can discover it by `rel="help"` or `#supportRequestLink`. The HTML head
also advertises the issue tracker and `/llms.txt`, which documents the reporting
workflow even when JavaScript, startup or WebMCP fails.

`prepare_issue_report` creates a GitHub issue draft from a 10–120 character
`title`, a 10–2000 character `description`, and `area` (`page`, `webmcp`, `other`).
Include reproduction steps, expected/actual behavior or the requested feature,
and relevant browser/tool details. The tool works without a loaded design, adds
the loaded app version, and returns the repository, issue tracker, new-issue
URL, title and body. It is read-only and does not submit, navigate, fetch, or
attach design data, page URLs or logs. Report text is excluded from automatic
tool telemetry.

Search existing issues, then use an authenticated GitHub integration to create
an issue in `SunboX/ecadforge_app`, or open `new_issue_url` and submit the form.
For long encoded URLs, `prefilled: false` means the title/body must be pasted
from the result. `submitted: false` always means this tool only prepared a
draft; only GitHub's actual created issue is submission evidence. GitHub
authentication and repository permission are required. Reports are public;
keep private design data, file names, paths, prompts and secrets out of them.

The existing Analytics feedback channel remains separate:

`submit_agent_feedback` deliberately sends a supplied generic summary to
`https://analytics.andrefiedler.de/v1/collect`. It is annotated
`readOnlyHint: false` and `consequentialHint: true`, and is omitted on the oldest
positional API because that API cannot carry those annotations. Inspection
tools remain read-only. The summary is never generated or submitted automatically.

Use `kind` (`feature_request` or `bug_report`), `area` (`discovery`, `search`,
`connectivity`, `bom`, `pcb`, `performance`, `output`, `other`), a 10–500 character
`summary`, and optionally a registered `related_tool`. Describe capabilities or
reproducible behavior generically. Never include private design data, prompts,
paths, names, personal data or secrets. Feedback text is deliberate outbound
content, not automatically redacted design data.

```json
{
    "kind": "feature_request",
    "area": "output",
    "summary": "Provide selectable columns in compact result tables.",
    "related_tool": "list_components"
}
```

The tool waits for actual collector acknowledgement, reports unavailable or
rejected submissions, deduplicates successful identical requests in memory,
and limits a page to ten submissions. Analytics validates fields and origin,
limits submissions per site/IP/hour, and renders feedback as untrusted text.
Submissions appear in the dashboard; they do not automatically create issues,
change source code, or promise implementation.

## Supported Tools

| Tool                              | Purpose                                                                |
| --------------------------------- | ---------------------------------------------------------------------- |
| `prepare_issue_report`            | Prepare a public GitHub support, bug or feature report for submission. |
| `submit_agent_feedback`           | Submit a generic feature need or problem report to Analytics.          |
| `list_designs`                    | List loaded browser-session documents.                                 |
| `list_components`                 | List components by reference-designator prefix.                        |
| `list_nets`                       | List net names for one loaded design.                                  |
| `review_design`                   | Summarize loaded design coverage, metadata, and diagnostics.           |
| `audit_design`                    | Report parser, metadata, and connectivity issues.                      |
| `crossref_net`                    | Compare one schematic net against matching PCB pads.                   |
| `compare_schematic_pcb`           | Compare all schematic nets against matching PCB pads.                  |
| `export_schematic_pcb_comparison` | Return a local JSON comparison artifact with explicit identifiers.     |
| `summarize_design`                | Return an agent-friendly loaded-design summary.                        |
| `find_components`                 | Search common component metadata fields.                               |
| `query_bom_item`                  | Find BOM rows by refdes, MPN, or text pattern.                         |
| `list_pin_connections`            | List compact pin-to-net rows for one component.                        |
| `query_net`                       | Return direct pin membership for one schematic net.                    |
| `list_component_types`            | Count components by reference-designator prefix.                       |
| `list_diagnostics`                | Return parser diagnostics directly.                                    |
| `compare_bom_pcb`                 | Compare BOM rows against PCB components.                               |
| `list_single_pin_nets`            | List schematic nets with exactly one connected pin.                    |
| `query_pcb_component`             | Return PCB placement, pads, and model metadata.                        |
| `query_pcb_net`                   | Return physical PCB membership for one net.                            |
| `summarize_pcb`                   | Summarize board, placement, routing, and stackup data.                 |
| `list_design_rules`               | List compact normalized PCB design rules.                              |
| `review_fabrication_readiness`    | Review PCB fabrication-readiness signals.                              |
| `search_nets`                     | Search loaded net names with a case-insensitive regex.                 |
| `search_components_by_refdes`     | Search components by reference designator.                             |
| `search_components_by_mpn`        | Search components by part number metadata.                             |
| `search_component_descriptions`   | Search components by description metadata.                             |
| `query_component`                 | Return one component with known pin connections.                       |
| `query_xnet_by_net_name`          | Trace connectivity starting from a net.                                |
| `query_xnet_by_pin_name`          | Trace connectivity starting from `REFDES.PIN`.                         |

Search tools reject patterns that match every candidate so an agent does not
accidentally dump a large loaded design through a broad wildcard query.

`list_components` and `list_nets` accept optional `limit` and `offset`
arguments. `list_components` also accepts `compact: true`, which returns only
the component fields agents usually need for planning (`refdes`, `mpn`,
`value`, `count`, and `dns` when present) plus pagination metadata.

## Examples

List loaded documents:

```json
{
    "tool": "list_designs",
    "arguments": {}
}
```

List resistor groups in the active design:

```json
{
    "tool": "list_components",
    "arguments": {
        "type": "R"
    }
}
```

List a compact page of resistor groups:

```json
{
    "tool": "list_components",
    "arguments": {
        "type": "R",
        "compact": true,
        "limit": 10,
        "offset": 0
    }
}
```

Review loaded design coverage:

```json
{
    "tool": "review_design",
    "arguments": {}
}
```

Audit parser, metadata, and connectivity issues:

```json
{
    "tool": "audit_design",
    "arguments": {
        "max_issues": 25
    }
}
```

Compare a schematic net against PCB pads:

```json
{
    "tool": "crossref_net",
    "arguments": {
        "net_name": "I2C_SDA"
    }
}
```

Compare all schematic nets against PCB pads:

```json
{
    "tool": "compare_schematic_pcb",
    "arguments": {}
}
```

Summarize the loaded session:

```json
{
    "tool": "summarize_design",
    "arguments": {}
}
```

Find components across common metadata:

```json
{
    "tool": "find_components",
    "arguments": {
        "query": "0402",
        "limit": 10
    }
}
```

Find a BOM item:

```json
{
    "tool": "query_bom_item",
    "arguments": {
        "refdes": "R1"
    }
}
```

List component pin connections:

```json
{
    "tool": "list_pin_connections",
    "arguments": {
        "refdes": "U1"
    }
}
```

Query direct net membership:

```json
{
    "tool": "query_net",
    "arguments": {
        "net_name": "PP3V3"
    }
}
```

List component type counts:

```json
{
    "tool": "list_component_types",
    "arguments": {}
}
```

List parser diagnostics:

```json
{
    "tool": "list_diagnostics",
    "arguments": {}
}
```

Compare BOM rows against PCB components:

```json
{
    "tool": "compare_bom_pcb",
    "arguments": {}
}
```

List single-pin nets:

```json
{
    "tool": "list_single_pin_nets",
    "arguments": {}
}
```

Query a PCB component placement:

```json
{
    "tool": "query_pcb_component",
    "arguments": {
        "refdes": "U1"
    }
}
```

Query physical PCB membership for a net:

```json
{
    "tool": "query_pcb_net",
    "arguments": {
        "net_name": "PP3V3"
    }
}
```

Summarize the loaded PCB:

```json
{
    "tool": "summarize_pcb",
    "arguments": {}
}
```

List parsed PCB design rules:

```json
{
    "tool": "list_design_rules",
    "arguments": {}
}
```

Review fabrication readiness:

```json
{
    "tool": "review_fabrication_readiness",
    "arguments": {}
}
```

Search for I2C nets:

```json
{
    "tool": "search_nets",
    "arguments": {
        "pattern": "i2c"
    }
}
```

Query one component:

```json
{
    "tool": "query_component",
    "arguments": {
        "refdes": "U1"
    }
}
```

Trace from a component pin while skipping capacitors:

```json
{
    "tool": "query_xnet_by_pin_name",
    "arguments": {
        "pin_name": "U1.5",
        "skip_types": ["C"]
    }
}
```

## Connectivity Behavior

Extended-net tools traverse through two-pin series components with prefixes
`R`, `RS`, `FR`, `C`, `L`, and `FB`. Traversal stops at recognized power and
ground rails. DNS/DNP components are excluded by default and can be included
with `include_dns: true`.

`list_nets` and `search_nets` read the selected Altium or KiCad document's
declared schematic and PCB net tables. They include named nets without attached
pins, remove duplicate/blank names, and do not switch to a different loaded
document. `list_nets` applies pagination after collecting and sorting the names.
Retained native models in canonical document envelopes follow the same path.

Net-name availability does not imply schematic pin connectivity. `hasConnectivity`
in `list_designs` describes the schematic pin graph. PCB-only documents can list
and search their net names while schematic traversal tools still return a missing
connectivity error. Use `query_pcb_net` to inspect physical PCB membership.
Documents without declared names still return a missing-data error.

`audit_design` reports parser diagnostics, duplicate reference designators,
missing metadata (`mpn`, description, value, footprint), schematic documents
without nets, and single-pin nets. `crossref_net` and
`compare_schematic_pcb` pair the selected schematic with a same-base-name PCB
when possible, fall back to another loaded PCB, and return matched pins or
missing schematic/PCB nodes. `query_bom_item`, `find_components`, and
`list_pin_connections` use normalized metadata and schematic connectivity only;
they do not expose raw native file records. `query_net` reports direct net
membership without traversal, while `compare_bom_pcb` compares normalized BOM
designators and footprint-like metadata against PCB component placements.
PCB-focused tools select a PCB document directly when `design` targets one. If
the active document is a schematic, they try a same-base-name loaded PCB before
falling back to another loaded PCB. `query_pcb_component`, `query_pcb_net`,
`summarize_pcb`, `list_design_rules`, and `review_fabrication_readiness` expose
compact normalized PCB facts only; they do not expose raw native rule streams,
primitive records, or source file contents.

Board queries tell drilled objects apart by what they are. Plated holes of parts
count as pads, together with pads that have no hole. A via counts once, also
when both a row of its own and the route of a trace state it. Holes without
copper are neither pads nor vias. `drills` in `summarize_pcb` and the
`drill_data` check list them as `unplated_holes`, and `total_holes` is the sum
of all three kinds.

## Local comparison artifact

Call `export_schematic_pcb_comparison` with explicit loaded-document selectors:

```json
{
    "design": "sheet-document-id",
    "pcb_design": "board-document-id"
}
```

The result has `file_name`, `mime_type: "application/json"`, and `content`.
Save `content` directly to a local file named by `file_name`. No browser download,
filesystem access, feedback submission, or network write occurs in the export
handler. This tool also bypasses automatic invocation analytics. Normal page
startup, runtime transport messages, and other tool calls retain their existing
behavior. An external agent controls where it saves the artifact.

The JSON body has `schema_version: 1`, `kind: "schematic_pcb_comparison"`,
`identifier_scope: "loaded_session"`, explicit `designs.schematic` and
`designs.pcb` identities, `components`, and the complete connectivity
`comparison`. Components include reference designators and identifiers for each
side; an absent component has a null identifier on that side. Logical identifiers
are JSON-encoded tuples of loaded document IDs and reference designators, avoiding
delimiter collisions. They remain stable for the same loaded documents across
native and MCP-B calls, selector aliases, and repeated exports. Reloading a file
can create new session IDs; these are not persistent CAD UUIDs or content hashes.

Selection failures retain a human-readable `error` and add a machine-readable
`code`: `no_design_loaded`, `design_not_found`, `ambiguous_design`,
`missing_schematic_connectivity`, or `missing_pcb_pads`. The export uses the
existing pairing policy when selectors are omitted; use explicit IDs for a
bounded audit. An explicitly selected PCB must contain PCB pad data.

Native callbacks return the application object directly. MCP-B transport results
carry the same object in `structuredContent`, JSON text in `content`, and
`isError: true` for returned application failures. Cancellation remains a rejected
execution with the genuine signal's reason; it is not a successful comparison or
an exported artifact. Synchronous comparisons check cancellation before reading
the session and cannot be interrupted mid-loop.

Regression coverage uses repository-owned fake ECAD data and the actual MCP-B
server with an in-process transport. It checks artifact equality against native
provider callbacks, structured errors, request cancellation, stable IDs, and the
absence of export analytics or feedback. Native browser validation remains a
separate integration check from these provider-level assertions.

## Unsupported In Browser WebMCP

The browser implementation intentionally does not:

- scan local directories from a tool call
- open arbitrary local filesystem paths
- run desktop EDA binaries
- export external CAD netlists
- mutate the loaded ECAD session

Use the normal ECAD Forge file picker, folder picker, drag-and-drop area, demo
buttons, or Git URL intake to load a design before calling WebMCP tools.
