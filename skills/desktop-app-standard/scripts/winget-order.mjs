import {load} from './vendor/js-yaml.mjs';

const wingetTool = /\b(?:wingetcreate|winget-releaser|komac)\b/i;

function runsPublishCommand(run) {
  const commands = run.replace(/[\\`]\r?\n[ \t]*/g, ' ').split(/\r?\n/);
  return commands.some(line => {
    const cmd = line.trim();
    if (/^gh release create\b/.test(cmd)) return !/\s(?:--draft|-d)\b(?!=false\b)/.test(cmd);
    if (/^gh (?:api|release edit)\b/.test(cmd)) return /\s(?:--draft=false|-[fF]\s+draft=false)\b/.test(cmd);
    return /^(?:node\s+\S*release-state\.mjs\s+publish\b|(?:&\s+|(?:pwsh|powershell)\s+(?:-File\s+)?)?\S*publish-release\.ps1\s+.*-Phase\s+Publish\b)/i.test(cmd);
  });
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

// A known publication suffices. Otherwise keep conditional and unresolved evidence for review.
function publication(jobs, resolveCall) {
  let result = 'none';
  for (const job of jobs) {
    if (!job || job.if === false) continue;
    if (job.uses) {
      const status = resolveCall(job.uses);
      if (status === 'public' && (job.if ?? true) === true) return status;
      if (status !== 'none') result = 'unknown';
      continue;
    }
    for (const step of job.steps ?? []) {
      if (step.if === false) continue;
      const status = stepPublication(step);
      if (status === 'public' && (job.if ?? true) === true && (step.if ?? true) === true) return status;
      if (status !== 'none') result = 'unknown';
    }
  }
  return result;
}

function* ancestors(job, jobs, seen = new Set()) {
  for (const name of [job.needs ?? []].flat()) {
    if (seen.has(name) || !Object.hasOwn(jobs, name)) continue;
    seen.add(name);
    yield jobs[name];
    yield* ancestors(jobs[name], jobs, seen);
  }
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
        if (called?.jobs) resolved.set(uses, publication(Object.values(called.jobs), resolveCall));
      } catch { /* An unresolved call is reported at its caller. */ }
    }
    return resolved.get(uses);
  }

  let unresolved = null;
  for (const [name, job] of Object.entries(jobs)) {
    if (!job?.steps?.some(step => wingetTool.test(step.run) || wingetTool.test(step.uses))) continue;
    const status = publication(ancestors(job, jobs), resolveCall);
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
