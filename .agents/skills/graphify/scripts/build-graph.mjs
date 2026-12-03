import fs from 'node:fs';
import path from 'node:path';

const ROOT = process.cwd();
const SRC_DIR = path.join(ROOT, 'src');
const OUT_DIR = path.join(ROOT, 'graphify-out');
const EXTS = ['.ts', '.tsx', '.d.ts'];

function toPosix(p) {
  return p.split(path.sep).join('/');
}

function walkTsFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkTsFiles(full));
    } else if (entry.isFile() && /\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

function resolveImport(fromFile, specifier, knownFiles) {
  let base = null;
  if (specifier.startsWith('@/')) {
    base = path.join(SRC_DIR, specifier.slice(2));
  } else if (specifier.startsWith('.')) {
    base = path.resolve(path.dirname(fromFile), specifier);
  } else {
    return null;
  }

  const candidates = [
    base,
    ...EXTS.map((ext) => base + ext),
    ...EXTS.map((ext) => path.join(base, `index${ext}`)),
  ];

  for (const candidate of candidates) {
    const rel = toPosix(path.relative(ROOT, candidate));
    if (knownFiles.has(rel)) return rel;
  }
  return null;
}

function getDomain(relPath) {
  const parts = relPath.replace(/^src\//, '').split('/');
  if (parts.length === 1) return 'root';
  if (parts[0] === 'components' && parts.length > 2) {
    return `components/${parts[1]}`;
  }
  return parts[0];
}

function stripComments(code) {
  return code
    .replace(/\/\*[\s\S]*?\*\//g, ' ')
    .replace(/(^|[^:\\])\/\/.*$/gm, '$1');
}

function parseFile(absPath, relPath, knownFiles) {
  const raw = fs.readFileSync(absPath, 'utf8');
  const code = stripComments(raw);

  const imports = [];
  const externalImports = new Set();
  const exports = new Set();

  const recordSpecifier = (spec) => {
    const target = resolveImport(absPath, spec, knownFiles);
    if (target) {
      imports.push(target);
    } else if (!spec.startsWith('.') && !spec.startsWith('@/')) {
      externalImports.add(spec);
    }
  };

  // Static imports & re-exports: import ... from 'x', import 'x', export ... from 'x'
  const staticRe = /(?:^|\n)\s*(?:import|export)\s+(?:type\s+)?(?:[^'"\n;]*?\bfrom\s+)?['"]([^'"]+)['"]/g;
  for (const m of code.matchAll(staticRe)) {
    recordSpecifier(m[1]);
  }

  // Dynamic imports: import('x')
  const dynRe = /\bimport\(\s*['"]([^'"]+)['"]\s*\)/g;
  for (const m of code.matchAll(dynRe)) {
    recordSpecifier(m[1]);
  }

  // Named declaration exports
  const declRe = /(?:^|\n)\s*export\s+(?:declare\s+)?(?:async\s+)?(?:function\*?|class|interface|type|enum|const|let|var)\s+([A-Za-z_$][\w$]*)/g;
  for (const m of code.matchAll(declRe)) {
    exports.add(m[1]);
  }

  // Export lists: export { a, b as c }
  const listRe = /(?:^|\n)\s*export\s+(?:type\s+)?\{([^}]+)\}/g;
  for (const m of code.matchAll(listRe)) {
    for (const part of m[1].split(',')) {
      const cleaned = part.trim().replace(/^type\s+/, '');
      if (!cleaned) continue;
      const asMatch = cleaned.match(/\bas\s+([A-Za-z_$][\w$]*)$/);
      const name = asMatch ? asMatch[1] : cleaned.split(/\s+/)[0];
      if (name && /^[A-Za-z_$][\w$]*$/.test(name)) exports.add(name);
    }
  }

  // Default export
  if (/(?:^|\n)\s*export\s+default\b/.test(code)) {
    exports.add('default');
  }

  const isTest =
    relPath.includes('/__tests__/') || /\.(test|spec)\.(ts|tsx)$/.test(relPath);

  return {
    id: relPath,
    domain: getDomain(relPath),
    isTest,
    exports: [...exports].sort(),
    imports: [...new Set(imports)].sort(),
    externalImports: [...externalImports].sort(),
  };
}

function buildGraph() {
  const absFiles = walkTsFiles(SRC_DIR);
  const relMap = new Map();
  for (const abs of absFiles) {
    relMap.set(toPosix(path.relative(ROOT, abs)), abs);
  }
  const knownFiles = new Set(relMap.keys());

  const nodes = [];
  const edges = [];
  const inDegree = new Map();
  const outDegree = new Map();

  for (const rel of knownFiles) {
    inDegree.set(rel, 0);
    outDegree.set(rel, 0);
  }

  for (const [rel, abs] of relMap.entries()) {
    const parsed = parseFile(abs, rel, knownFiles);
    nodes.push(parsed);
    for (const target of parsed.imports) {
      edges.push({ from: rel, to: target, isTestEdge: parsed.isTest });
      outDegree.set(rel, (outDegree.get(rel) || 0) + 1);
      if (!parsed.isTest) {
        inDegree.set(target, (inDegree.get(target) || 0) + 1);
      }
    }
  }

  for (const node of nodes) {
    node.inDegree = inDegree.get(node.id) || 0;
    node.outDegree = outDegree.get(node.id) || 0;
  }

  nodes.sort((a, b) => b.inDegree - a.inDegree || a.id.localeCompare(b.id));

  const godNodes = nodes
    .filter((n) => !n.isTest && n.inDegree > 0)
    .slice(0, 15)
    .map((n) => ({
      id: n.id,
      domain: n.domain,
      inDegree: n.inDegree,
      outDegree: n.outDegree,
      exports: n.exports.slice(0, 8),
    }));

  const domainCounts = {};
  const domainEdges = new Map();
  const nodeDomain = new Map(nodes.map((n) => [n.id, n.domain]));

  for (const n of nodes) {
    domainCounts[n.domain] = (domainCounts[n.domain] || 0) + 1;
  }
  for (const e of edges) {
    if (e.isTestEdge) continue;
    const fromD = nodeDomain.get(e.from);
    const toD = nodeDomain.get(e.to);
    if (fromD && toD && fromD !== toD) {
      const key = `${fromD} -> ${toD}`;
      domainEdges.set(key, (domainEdges.get(key) || 0) + 1);
    }
  }

  const graph = {
    generatedAt: new Date().toISOString(),
    stats: {
      totalFiles: nodes.length,
      sourceFiles: nodes.filter((n) => !n.isTest).length,
      testFiles: nodes.filter((n) => n.isTest).length,
      totalEdges: edges.length,
      domains: Object.keys(domainCounts).length,
    },
    godNodes,
    domainCounts,
    nodes,
    edges,
  };

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(
    path.join(OUT_DIR, 'graph.json'),
    JSON.stringify(graph, null, 2),
    'utf8'
  );

  const report = [
    '# Meyker Codebase Graph Report',
    '',
    `Generated: ${graph.generatedAt}`,
    '',
    '## Summary',
    `- **Total files:** ${graph.stats.totalFiles} (${graph.stats.sourceFiles} source, ${graph.stats.testFiles} test)`,
    `- **Internal import edges:** ${graph.stats.totalEdges}`,
    `- **Domains:** ${graph.stats.domains}`,
    '',
    '## Top God Nodes (Most Imported Source Modules)',
    '',
    '| Module | Domain | In-Degree | Out-Degree | Key Exports |',
    '| :--- | :--- | ---: | ---: | :--- |',
    ...godNodes.map(
      (g) =>
        `| \`${g.id}\` | ${g.domain} | ${g.inDegree} | ${g.outDegree} | ${
          g.exports.length ? g.exports.map((e) => `\`${e}\``).join(', ') : '—'
        } |`
    ),
    '',
    '## Domains',
    '',
    '| Domain | Files |',
    '| :--- | ---: |',
    ...Object.entries(domainCounts)
      .sort((a, b) => b[1] - a[1])
      .map(([d, c]) => `| ${d} | ${c} |`),
    '',
    '## Domain Dependencies',
    '',
    '```mermaid',
    'flowchart LR',
    ...[...domainEdges.entries()]
      .sort((a, b) => b[1] - a[1])
      .slice(0, 25)
      .map(([pair, count]) => {
        const [from, to] = pair.split(' -> ');
        const safe = (s) => s.replace(/[^a-zA-Z0-9]/g, '_');
        return `  ${safe(from)}["${from}"] -->|${count}| ${safe(to)}["${to}"]`;
      }),
    '```',
    '',
  ].join('\n');

  fs.writeFileSync(path.join(OUT_DIR, 'GRAPH_REPORT.md'), report, 'utf8');
  console.log(
    `Graph updated: ${graph.stats.totalFiles} files, ${graph.stats.totalEdges} edges -> graphify-out/`
  );
}

buildGraph();
