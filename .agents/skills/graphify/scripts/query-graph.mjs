import fs from 'node:fs';
import path from 'node:path';

const GRAPH_PATH = path.join(process.cwd(), 'graphify-out', 'graph.json');

if (!fs.existsSync(GRAPH_PATH)) {
  console.error('graphify-out/graph.json not found. Run: npm run graph:update');
  process.exit(1);
}

const graph = JSON.parse(fs.readFileSync(GRAPH_PATH, 'utf8'));
const args = process.argv.slice(2);

function printGodNodes() {
  console.log('Top God Nodes (by non-test in-degree):');
  for (const g of graph.godNodes) {
    console.log(
      `  [${g.inDegree} in / ${g.outDegree} out] ${g.id} (${g.domain})`
    );
  }
}

function printNode(query) {
  const norm = query.replace(/\\/g, '/').toLowerCase();
  const matches = graph.nodes.filter((n) => n.id.toLowerCase().includes(norm));
  if (matches.length === 0) {
    console.log(`No node matching "${query}".`);
    return;
  }
  for (const node of matches.slice(0, 5)) {
    const dependents = graph.edges
      .filter((e) => e.to === node.id)
      .map((e) => e.from);
    console.log(`\nNode: ${node.id} (${node.domain})`);
    console.log(`  Exports (${node.exports.length}): ${node.exports.join(', ') || 'none'}`);
    console.log(`  Imports (${node.imports.length}):`);
    for (const imp of node.imports) console.log(`    -> ${imp}`);
    console.log(`  Imported by (${dependents.length}):`);
    for (const dep of dependents) console.log(`    <- ${dep}`);
  }
}

function searchNodes(term) {
  const q = term.toLowerCase();
  const matches = graph.nodes.filter(
    (n) =>
      n.id.toLowerCase().includes(q) ||
      n.exports.some((e) => e.toLowerCase().includes(q))
  );
  console.log(`Matches for "${term}" (${matches.length}):`);
  for (const m of matches.slice(0, 20)) {
    console.log(`  ${m.id} [in:${m.inDegree}, out:${m.outDegree}]`);
  }
}

if (args.includes('--god-nodes')) {
  printGodNodes();
} else if (args.includes('--node')) {
  const idx = args.indexOf('--node');
  printNode(args[idx + 1] || '');
} else if (args.includes('--search')) {
  const idx = args.indexOf('--search');
  searchNodes(args[idx + 1] || '');
} else if (args[0]) {
  searchNodes(args[0]);
} else {
  printGodNodes();
}
