// unbash is bundled from the version in package-lock.json for standalone skill installs:
// npx esbuild@0.25.12 node_modules/unbash/dist/parser.js --bundle --platform=node --format=esm --outfile=skills/desktop-app-standard/scripts/vendor/unbash.mjs
import {parse, forEachChild} from './vendor/unbash.mjs';

function words(node) {
  return [node.name?.value, ...node.suffix.filter(part => part.type === 'Word').map(word => word.value)];
}

function invocation(node) {
  const args = words(node);
  if (['exec', 'command'].includes(args[0])) {
    if (args[1] === '--') return args.slice(2);
    if (!args[1]?.startsWith('-')) return args.slice(1);
  }
  return args;
}

function literalCondition(clause) {
  const [statement] = clause.commands;
  const cmd = statement?.command;
  if (clause.commands.length === 1 && !statement.background && cmd.type === 'Command' &&
      !cmd.prefix.length && !cmd.suffix.length) {
    if (cmd.name?.value === 'false') return false;
    if (['true', ':'].includes(cmd.name?.value)) return true;
  }
}

// Walk potentially executed commands, keeping quoted examples and untaken literal branches out.
function any(node, predicate, onDefinition) {
  if (!node) return false;
  if (onDefinition && node.type === 'Function') {
    onDefinition(node);
    return false;
  }
  if (predicate(node)) return true;
  if (node.type === 'If' && !node.elif.length) {
    const condition = literalCondition(node.clause);
    if (condition !== undefined) return any(condition ? node.then : node.else, predicate, onDefinition);
  }
  let match = false;
  forEachChild(node, child => { if (!match) match = any(child, predicate, onDefinition); });
  return match;
}

export function bashSubmission(script, submits) {
  const functions = new Map(), visited = new Set(), pending = [parse(script)];
  let indirect = false;
  while (pending.length) {
    const block = pending.pop();
    if (visited.has(block)) continue;
    visited.add(block);
    const found = any(block, node => {
      if (node.type !== 'Command') return false;
      if (node.name?.value === 'eval' || node.name?.text.includes('$')) indirect = true;
      const body = functions.get(node.name?.value);
      if (!body) return submits(invocation(node));
      pending.push(body);
      return false;
    }, fn => functions.set(fn.name.value, fn.body));
    if (found) return 'submit';
  }
  // A dynamic call may reach a declared helper. Do not infer which function ran.
  if (indirect && [...functions.values()].some(body =>
    any(body, node => node.type === 'Command' && submits(invocation(node))))) return 'unknown';
  return 'none';
}

// Only these options have modelled effects. In particular, -n/noexec makes
// subsequent text syntax-only. Unknown switches are a boundary for the proof.
function setOptions(args, options) {
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--' || arg === '{0}') break;
    if (!/^[-+][euox]+$/.test(arg)) return false;
    const enabled = arg[0] === '-';
    for (const flag of arg.slice(1)) {
      if (flag === 'e') options.errexit = enabled;
      if (flag === 'o') {
        const option = args[++i];
        if (option === 'errexit' || option === 'pipefail') options[option] = enabled;
        else return false;
      }
    }
  }
  return true;
}

function captureScript(command) {
  if (command.name || command.prefix.length !== 1 || command.suffix.length) return;
  const [assignment] = command.prefix;
  let parts = assignment.value?.parts;
  if (parts?.length === 1 && parts[0].type === 'DoubleQuoted') parts = parts[0].parts;
  if (parts?.length === 1 && parts[0].type === 'CommandExpansion') return parts[0].script;
}

function shellControl(node) {
  if (node.type !== 'Command') return [];
  const args = words(node);
  let i = 0;
  while (['builtin', 'command'].includes(args[i])) {
    i++;
    if (args[i] === '--') i++;
  }
  return args.slice(i);
}

function mayBypassLaterCommands(node) {
  return any(node, n => n.type === 'Function' ||
    ['exit', 'return', 'exec', 'eval', '.', 'source', 'trap'].includes(shellControl(n)[0]));
}

// A candidate found by tree traversal becomes public only when a successful step
// requires it to succeed. For unmodelled compound commands keep the candidate unknown.
export function bashPublication(script, shell, publish) {
  const tree = parse(script);
  const candidate = any(tree, node => node.type === 'Command' && publish(invocation(node)) !== 'none');
  if (tree.errors?.length) return candidate || /gh\s+(?:release|api)|release-state\.mjs|publish-release\.ps1/i.test(script)
    ? 'unknown' : 'none';
  if (!candidate) return 'none';
  function proves(node, options, final) {
    switch (node.type) {
      case 'Script':
      case 'CompoundList': {
        const local = {...options};
        for (const [i, statement] of node.commands.entries()) {
          if (statement.background) continue;
          const cmd = statement.command;
          if (proves(cmd, local, final && i === node.commands.length - 1)) return true;
          // Paths which exit successfully here can skip every later command.
          if (mayBypassLaterCommands(cmd)) break;
          const [name, ...args] = shellControl(cmd);
          if (name === 'set') {
            if (!setOptions(args, local)) return false;
          } else if (any(cmd, n => shellControl(n)[0] === 'set')) return false;
        }
        return false;
      }
      case 'Command': {
        if (!final && !options.errexit) return false;
        if (publish(invocation(node)) === 'public') return true;
        const script = captureScript(node);
        return !!script && proves(script, {...options, errexit: false}, true);
      }
      case 'Pipeline': {
        if (node.prefixes.some(prefix => prefix.type === 'Negation') || !(final || options.errexit)) return false;
        const required = options.pipefail ? node.commands : node.commands.slice(-1);
        return required.some(cmd => cmd.type === 'Command' && publish(invocation(cmd)) === 'public');
      }
      case 'AndOr': {
        if (!final || !node.operators.every(op => op === '&&')) return false;
        // Bash suppresses errexit in tested compound commands, even across
        // an inner set -e. Only use straightforward invocations as evidence here.
        for (const cmd of node.commands) {
          if (cmd.type !== 'Command') return false;
          if (publish(invocation(cmd)) === 'public') return true;
          if (mayBypassLaterCommands(cmd) || shellControl(cmd)[0] === 'set') break;
        }
        return false;
      }
      case 'If': {
        if (node.elif.length) return false;
        const condition = literalCondition(node.clause);
        if (condition === true) return proves(node.then, options, final);
        if (condition === false) return !!node.else && proves(node.else, options, final);
        return false;
      }
      case 'Redirected': return proves(node.command, options, final);
      case 'BraceGroup':
      case 'Subshell': return proves(node.body, options, final);
      default: return false;
    }
  }
  // Explicit bash uses -eo pipefail. The implicit Unix shell and sh use -e.
  // A custom shell template supplies its own invocation flags.
  const options = {errexit: !shell || ['sh', 'bash'].includes(shell), pipefail: shell === 'bash'};
  if (shell?.includes('{0}') && !setOptions(shell.split(/\s+/).slice(1), options)) return 'unknown';
  return proves(tree, options, true) ? 'public' : 'unknown';
}
