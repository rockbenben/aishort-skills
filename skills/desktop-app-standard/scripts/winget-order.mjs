import {load} from './vendor/js-yaml.mjs';

const wingetTool = /\b(?:wingetcreate|winget-releaser|komac)\b/i;

// Keep quoted '#' characters, but remove shell comments before joining continued lines.
function commandLines(script) {
  if (typeof script !== 'string') return [];
  return script.replace(/"(?:\\.|[^"\\\r\n])*"|'[^'\r\n]*'|(?:^|[ \t])#[^\r\n]*/gm,
    part => part.trimStart().startsWith('#') ? '' : part)
    .replace(/[\\`]\r?\n[ \t]*/g, ' ').split(/\r?\n/).map(line => line.trim());
}

function runsPublishCommand(run) {
  return commandLines(run).some(line => {
    // Inspect the RHS of a command capture, never a command example passed to echo.
    const capture = /^(?:export\s+)?[A-Za-z_]\w*=(?:"\$\((.+)\)"|\$\((.+)\))$/.exec(line);
    const cmd = capture?.[1] ?? capture?.[2] ?? line;
    const words = (cmd.match(/(?:[^\s'"]|"(?:\\.|[^"\\])*"|'[^']*')+/g) ?? [])
      .map(word => word.replace(/"((?:\\.|[^"\\])*)"|'([^']*)'/g, (_, double, single) => double ?? single));
    const [program, subcommand, operation] = words;
    if (program === 'gh' && subcommand === 'release' && operation === 'create')
      return !words.some(word => /^(?:-d|--draft)(?:$|=(?!false$))/.test(word));
    if (program === 'gh' && (subcommand === 'api' || (subcommand === 'release' && operation === 'edit')))
      return words.some((word, i) => word === '--draft=false' ||
        (word === 'draft=false' && ['-F', '-f', '--field', '--raw-field'].includes(words[i - 1])));
    return /^(?:node\s+\S*release-state\.mjs\s+publish\b|(?:&\s+|(?:pwsh|powershell)\s+(?:-File\s+)?)?\S*publish-release\.ps1\s+.*-Phase\s+Publish\b)/i.test(cmd);
  });
}

function submitsWinget(step) {
  if (wingetTool.test(step.uses)) return true;
  const scripts = [step.run];
  if (/^nick-fields\/retry@/i.test(step.uses))
    scripts.push(step.with?.command, step.with?.on_retry_command, step.with?.new_command_on_retry);
  return scripts.some(script => commandLines(script).some(line => wingetTool.test(line)));
}

function stepPublication(step) {
  if (typeof step.run === 'string') return runsPublishCommand(step.run) ? 'public' : 'none';
  let draft;
  if (/^(?:softprops\/action-gh-release|ncipollo\/release-action)@/i.test(step.uses)) draft = step.with?.draft;
  else if (/^tauri-apps\/tauri-action@/i.test(step.uses) && step.with?.tagName) draft = step.with.releaseDraft;
  else return 'none';
  if (draft === true || draft === 'true') return 'none';
  return draft === undefined || draft === false || draft === 'false' ? 'public' : 'unknown';
}

function literalBoolean(value) {
  if (typeof value === 'boolean') return value;
  const literal = String(value).trim().replace(/^\$\{\{\s*(.*?)\s*\}\}$/, '$1');
  if (literal === 'true') return true;
  if (literal === 'false') return false;
  return undefined;
}

// A job inherits the success requirement of every transitive need unless it has a status condition.
function jobReachability(jobs) {
  const memo = new Map();
  function reachable(job) {
    if (!job) return undefined;
    if (memo.has(job)) return memo.get(job);
    memo.set(job, undefined); // Cyclic and unresolved edges cannot prove publication.
    let result = literalBoolean(job.if ?? true);
    if (result !== false && !hasStatusCondition(job.if)) {
      for (const name of [job.needs ?? []].flat()) {
        const parent = reachable(Object.hasOwn(jobs, name) ? jobs[name] : null);
        if (parent === false) { result = false; break; }
        if (parent === undefined) result = undefined;
      }
    }
    memo.set(job, result);
    return result;
  }
  return reachable;
}

const hasStatusCondition = condition => /\b(?:always|cancelled|failure|success)\s*\(/i.test(condition);
const requiresSuccess = node => literalBoolean(node['continue-on-error'] ?? false) === false;

function publication(jobs, resolveCall, dependent) {
  const reachable = jobReachability(jobs);
  const candidates = dependent ? upstreamJobs(dependent, jobs) : Object.values(jobs).map(job => [job, true]);
  let result = 'none';
  for (const [job, successRequired] of candidates) {
    const active = reachable(job);
    if (!job || active === false) continue;
    const required = successRequired && active === true && requiresSuccess(job);
    if (job.uses) {
      const status = resolveCall(job.uses);
      if (status === 'public' && required) return status;
      if (status !== 'none') result = 'unknown';
      continue;
    }
    for (const step of job.steps ?? []) {
      const enabled = literalBoolean(step.if ?? true);
      if (enabled === false) continue;
      const status = stepPublication(step);
      if (status === 'public' && required && enabled === true && requiresSuccess(step)) return status;
      if (status !== 'none') result = 'unknown';
    }
  }
  return result;
}

// An always()/failure() consumer can run even if its upstream publication failed.
// A second, success-dependent path to the same job can still establish ordering.
function upstreamJobs(dependent, jobs) {
  const upstream = new Map();
  function visit(job, successRequired) {
    const required = successRequired && !/\b(?:always|cancelled|failure)\s*\(/i.test(job.if);
    for (const name of [job.needs ?? []].flat()) {
      if (!Object.hasOwn(jobs, name)) continue;
      const parent = jobs[name];
      if (upstream.has(parent) && (upstream.get(parent) || !required)) continue;
      upstream.set(parent, required);
      visit(parent, required);
    }
  }
  visit(dependent, true);
  return upstream;
}

export function wingetOrder(source, workflows) {
  if (!wingetTool.test(source)) return null;
  const jobs = load(source)?.jobs ?? {};
  const resolved = new Map();
  function resolveCall(uses) {
    if (!/^\.\/\.github\/workflows\/[^/]+\.ya?ml$/.test(uses)) return 'unknown';
    if (resolved.has(uses)) return resolved.get(uses);
    resolved.set(uses, 'unknown'); // Missing, unreadable and cyclic calls need inspection.
    const target = workflows.get(uses.slice(2));
    if (target) {
      try {
        const called = load(target);
        if (called?.jobs) resolved.set(uses, publication(called.jobs, resolveCall));
      } catch { /* An unresolved call is reported at its caller. */ }
    }
    return resolved.get(uses);
  }

  let unresolved = null;
  for (const [name, job] of Object.entries(jobs)) {
    if (!job?.steps?.some(submitsWinget)) continue;
    const status = publication(jobs, resolveCall, job);
    if (status === 'public') continue;
    // Flow mappings and aliases may have no distinct job line. The detail always names the job.
    const headers = /^[\w-]+$/.test(name) ? [...source.matchAll(new RegExp(`^ +['"]?${name}['"]?:[ \\t]*$`, 'gm'))] : [];
    const line = headers.length === 1 ? source.slice(0, headers[0].index).split('\n').length : null;
    if (status === 'none') return {line, detail: name + ' 的依赖链中未找到公开 Release 的步骤，提交时安装包可能仍不可用。',
      fix: '让 winget job 依赖实际公开并核验 Release 的 job，再提交稳定版清单。'};
    unresolved = {line, severity: 'notice', confidence: 'unknown', detail: name + ' 的依赖链包含未核验的发布条件或复用工作流。',
      fix: '检查依赖 job 的生效条件与复用工作流，确认提交清单前已公开安装包。'};
  }
  return unresolved;
}
