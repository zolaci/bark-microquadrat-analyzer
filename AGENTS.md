# Repository navigation

For cross-file questions, use a small Graphify lookup when it saves context.
The helper refreshes a local index in `graphify-out/` using Graphify or `uvx`.
Use targeted source searches if neither is available.

```sh
sh tools/graphify.sh def samplingMask
sh tools/graphify.sh importers src/pattern/area.js
sh tools/graphify.sh query "fissure depth" --depth 1 --budget 350
```

Check the source before editing. Static call lists can miss worker messages.
For 4/a follow `src/workers/analysis.worker.js` to `js/v53/analysis.js`.
For 4/b follow `src/pattern/search.js` through `detection.worker.js` to `detect.js`.
