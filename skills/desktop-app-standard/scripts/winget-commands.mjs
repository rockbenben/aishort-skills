// Inspect the command forms used by the release workflows without executing a shell.
function dialect(shell, runner) {
  const program = String(shell ?? '').split(/\s/)[0].split(/[/\\]/).pop().replace(/\.exe$/i, '').toLowerCase();
  if (program === 'cmd') return 'cmd';
  if (['pwsh', 'powershell'].includes(program)) return 'pwsh';
  return !program && /windows/i.test(runner) ? 'pwsh' : 'sh';
}

function runDialect(step, job, workflow) {
  return dialect(step.shell ?? job.defaults?.run?.shell ?? workflow.defaults?.run?.shell, job['runs-on']);
}

function commands(script, shell) {
  if (typeof script !== 'string') return [];
  script = script.replace(/\r\n/g, '\n');
  const result = [];
  const escape = {sh: '\\', pwsh: '`', cmd: '^'}[shell];
  let words = [], word = '', inWord = false, quote = '', start = 0, previous = '';
  const captureQuotes = [];
  function finishWord() {
    if (inWord) words.push(word);
    word = ''; inWord = false;
  }
  function finish(end, separator) {
    finishWord();
    if (words.length) result.push({words, raw: script.slice(start, end).trim(), previous, separator});
    if (words.length || separator !== '\n') previous = separator;
    words = [];
  }
  for (let i = 0; i < script.length; i++) {
    const ch = script[i], next = script[i + 1];
    if (ch === escape && next && quote !== "'" && !(shell === 'cmd' && quote) &&
        !(shell === 'sh' && quote && !/["\\$`\n]/.test(next))) {
      i++;
      if (next !== '\n') { word += next; inWord = true; }
      continue;
    }
    // Keep a Bash substitution inside its containing command, including nested separators.
    if (shell === 'sh' && quote !== "'" && ch === '$' && next === '(') {
      captureQuotes.push(quote); quote = ''; word += '$('; inWord = true; i++; continue;
    }
    if (captureQuotes.length && !quote && ch === ')') {
      quote = captureQuotes.pop(); word += ch; continue;
    }
    if (ch === quote) { quote = ''; continue; }
    if (!quote && (ch === '"' || (ch === "'" && shell !== 'cmd'))) {
      quote = ch; inWord = true; continue;
    }
    if (!quote && !captureQuotes.length) {
      if (shell !== 'cmd' && ch === '#' && !inWord) {
        const end = script.indexOf('\n', i);
        finish(i, '\n'); i = end < 0 ? script.length : end; start = i + 1; continue;
      }
      const pair = script.slice(i, i + 2);
      const chain = pair === '&&' || pair === '||';
      if (chain || ch === '\n' || ch === '|' || (ch === ';' && shell !== 'cmd') ||
          (ch === '&' && shell !== 'pwsh' && !/[<>]/.test(script[i - 1]))) {
        const separator = chain ? pair : ch;
        finish(i, separator); i += separator.length - 1; start = i + 1; continue;
      }
      if (/\s/.test(ch)) { finishWord(); continue; }
    }
    inWord = true; word += ch;
  }
  finish(script.length, '');
  return result;
}

const releaseValues = new Set([
  '-n', '--notes', '-F', '--notes-file', '-t', '--title', '-R', '--repo', '--target',
  '--tag', '--discussion-category', '--notes-start-tag',
]);
const fieldFlags = new Set(['-f', '-F', '--field', '--raw-field']);
const apiValues = new Set([...fieldFlags, '-X', '--method', '-H', '--header', '-q', '--jq',
  '-p', '--preview', '-t', '--template', '--hostname', '--cache', '--input']);

function ghPublication(args) {
  const [subcommand, operation] = args;
  const api = subcommand === 'api';
  if (!api && !(subcommand === 'release' && ['create', 'edit'].includes(operation))) return 'none';
  let draft = api || operation === 'edit';
  const values = api ? apiValues : releaseValues;
  for (let i = api ? 1 : 2; i < args.length; i++) {
    const arg = args[i];
    if (arg === '--') break;
    const [flag, inline] = arg.split(/=(.*)/s);
    if (flag === '--help' || flag === '-h') return 'none';
    if (values.has(flag)) {
      const value = inline ?? args[++i];
      if (value === undefined) return 'none';
      if (api && fieldFlags.has(flag) && value?.startsWith('draft=')) draft = value !== 'draft=false';
    } else if (!api && (flag === '--draft' || (operation === 'create' && flag === '-d'))) {
      draft = inline !== 'false';
    }
  }
  return draft ? 'none' : 'public';
}

function executable(words, shell, raw) {
  if (shell === 'pwsh' && words[0] === '&') return words.slice(1);
  if (shell === 'pwsh' && /^['"]/.test(raw)) return [];
  if (shell === 'sh') {
    let i = 0;
    while (/^[A-Za-z_]\w*=/.test(words[i])) i++;
    if (i) return words.slice(i);
  }
  return words;
}

function publishes(command, shell) {
  const {raw, words} = command;
  const capture = shell === 'sh' && /^(?:(export|readonly|local|declare)\s+)?[A-Za-z_]\w*=(?:"\$\(([\s\S]*)\)"|\$\(([\s\S]*)\))$/.exec(raw);
  if (capture && words.length === (capture[1] ? 2 : 1)) {
    const inner = scriptPublication(capture[2] ?? capture[3], shell, true);
    return capture[1] && inner === 'public' ? 'unknown' : inner;
  }
  const [program, ...args] = executable(words, shell, raw);
  if (/^(?:gh|gh\.exe)$/i.test(program)) return ghPublication(args);
  if (/^node(?:\.exe)?$/i.test(program) && /(?:^|[/\\])release-state\.mjs$/i.test(args[0]) &&
      args[1] === 'publish') return 'public';
  const scriptArgs = /^(?:pwsh|powershell)(?:\.exe)?$/i.test(program) ? args : [program, ...args];
  const offset = /^-File$/i.test(scriptArgs[0]) ? 1 : 0;
  if (/(?:^|[/\\])publish-release\.ps1$/i.test(scriptArgs[offset]) &&
      scriptArgs.some((arg, i) => /^-Phase$/i.test(arg) && /^Publish$/i.test(scriptArgs[i + 1]))) return 'public';
  return 'none';
}

function scriptPublication(script, shell, inCapture = false) {
  let result = 'none';
  const list = commands(script, shell);
  const last = list.length - 1;
  // A successful final A && B chain requires both commands to have succeeded.
  let tail = last;
  while (tail > 0 && list[tail].previous === '&&') tail--;
  const requiredChain = tail < last && !['||', '|'].includes(list[tail].previous) &&
    !['||', '|', '&', '&&'].includes(list[last].separator);
  for (const [i, command] of list.entries()) {
    const status = publishes(command, shell);
    if (status === 'none') continue;
    // Actions runs Bash steps with errexit. Substitutions and Windows shells can mask
    // an earlier native failure when a later command supplies the exit status.
    const standalone = (i === last || (shell === 'sh' && !inCapture)) &&
      !['||', '&&', '|'].includes(command.previous) && !['||', '&&', '|', '&'].includes(command.separator);
    if (status === 'public' && (standalone || (requiredChain && i >= tail))) return 'public';
    result = 'unknown';
  }
  return result;
}

export function runPublication(step, job, workflow) {
  return scriptPublication(step.run, runDialect(step, job, workflow));
}

function submits(command, shell) {
  const [path, operation, ...args] = executable(command.words, shell, command.raw);
  const tool = path?.split(/[/\\]/).pop().toLowerCase().replace(/\.exe$/, '');
  if (!['komac', 'wingetcreate'].includes(tool) || args.some(arg => ['-h', '--help', '--dry-run'].includes(arg))) return false;
  if (operation === 'submit') return true;
  return ['new', 'update'].includes(operation) && (args.includes('--submit') || args.includes('-s'));
}

export function submitsWinget(step, job, workflow) {
  if (/\/winget-releaser@/i.test(step.uses)) return true;
  if (/^nick-fields\/retry@/i.test(step.uses)) {
    const inputs = step.with ?? {};
    const shell = dialect(inputs.shell, job['runs-on']);
    return [inputs.command, inputs.on_retry_command, inputs.new_command_on_retry]
      .some(script => commands(script, shell).some(command => submits(command, shell)));
  }
  const shell = runDialect(step, job, workflow);
  return commands(step.run, shell).some(command => submits(command, shell));
}
