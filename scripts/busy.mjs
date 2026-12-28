// §3.3.264: a busy machine on order, to see which tests only pass on a quiet one. The command is run again and again,
// a few copies at a time, all of them (and whatever they start) kept to a few cores and to a low priority: slow for
// the test, and the rest of the machine stays free for whoever sits at it.
//   node scripts/busy.mjs [--cores 4] [--from 0 | --share] [--copies 3] [--runs 20] [--limit 600] [--logs dir] -- <command...>
// `--limit`: a run that has not ended after so many seconds is stopped, with all it started, and is a red one.
// `--from`: the first of the cores, so that two of these can run side by side on cores of their own.
// `--share` (Windows): not certain cores but as much time as so many have, over all of them. For what draws in software:
// Chrome's drawing threads each want a core of their own, and one that may not have it never runs again.
// `{n}` in an argument is the run's number (a folder of its own for each).
// Prints each run's time and, for a red one, its red lines. Red if any run is.

import { execFile, execFileSync, spawn } from 'node:child_process';
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { constants, cpus, setPriority } from 'node:os';
import { join } from 'node:path';

const WIN = process.platform === 'win32';
const cut = process.argv.indexOf('--');
const own = process.argv.slice(2, cut);
const command = process.argv.slice(cut + 1);
const flag = (name, d) => (own.includes(`--${name}`) ? own[own.indexOf(`--${name}`) + 1] : d);
if (cut < 0 || !command.length) {
  console.error(
    'usage: node scripts/busy.mjs [--cores 4] [--from 0 | --share] [--copies 3] [--runs 20] [--limit 600] [--logs dir] -- <command...>',
  );
  process.exit(2);
}
const cores = Number(flag('cores', 4));
const from = Number(flag('from', 0));
const share = own.includes('--share');
const copies = Number(flag('copies', 3));
const runs = Number(flag('runs', 20));
const limit = Number(flag('limit', 600));
const logs = flag('logs', '');
if (logs) mkdirSync(logs, { recursive: true });

// What this process may use, all it starts may use, and no more. On Windows a job holds them to it: a plain affinity is
// handed down but not kept (Chrome's drawing process took every core). The job's one handle is ours, so whatever is
// left running ends with us.
const MASK = share ? 0 : (2 ** cores - 1) * 2 ** from;
const RATE = share ? Math.round((cores / cpus().length) * 10000) : 0;
const JOB = `
Add-Type @'
using System; using System.Runtime.InteropServices;
public static class Job {
  [StructLayout(LayoutKind.Sequential)] struct Limits {
    public long a, b; public uint Flags; public UIntPtr min, max; public uint active; public UIntPtr Affinity;
    public uint Priority, sched; public ulong i0, i1, i2, i3, i4, i5; public UIntPtr m0, m1, m2, m3; }
  [DllImport("kernel32", SetLastError = true)] static extern IntPtr CreateJobObject(IntPtr a, string n);
  [DllImport("kernel32", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr j, int c, ref Limits l, int n);
  [StructLayout(LayoutKind.Sequential)] struct Rate { public uint Flags, Of10000; }
  [DllImport("kernel32", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr j, int c, ref Rate r, int n);
  [DllImport("kernel32", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr j, IntPtr p);
  [DllImport("kernel32", SetLastError = true)] static extern IntPtr OpenProcess(uint a, bool i, int p);
  [DllImport("kernel32")] static extern IntPtr GetCurrentProcess();
  [DllImport("kernel32", SetLastError = true)] static extern bool DuplicateHandle(IntPtr a, IntPtr h, IntPtr b, out IntPtr o, uint x, bool i, uint f);
  static void Must(bool ok) { if (!ok) throw new System.ComponentModel.Win32Exception(Marshal.GetLastWin32Error()); }
  public static void Hold(int pid, ulong mask, uint rate) {
    IntPtr job = CreateJobObject(IntPtr.Zero, null), him = OpenProcess(0x1F0FFF, false, pid), his;
    Must(job != IntPtr.Zero && him != IntPtr.Zero);
    var l = new Limits { Flags = 0x2000 | 0x20 | (mask != 0 ? 0x10u : 0), Affinity = (UIntPtr)mask, Priority = 0x4000 };
    Must(SetInformationJobObject(job, 9, ref l, Marshal.SizeOf(l)));
    var r = new Rate { Flags = 1 | 4, Of10000 = rate };
    if (rate != 0) Must(SetInformationJobObject(job, 15, ref r, Marshal.SizeOf(r)));
    Must(DuplicateHandle(GetCurrentProcess(), job, him, out his, 0, false, 2));
    Must(AssignProcessToJobObject(job, him));
  }
}
'@
[Job]::Hold(${process.pid}, ${MASK}, ${RATE})`;
if (WIN) execFileSync('powershell', ['-NoProfile', '-Command', `$ErrorActionPreference = 'Stop'; ${JOB}`]);
else execFileSync('taskset', ['-a', '-p', '-c', `${from}-${from + cores - 1}`, String(process.pid)]);
setPriority(constants.priority.PRIORITY_BELOW_NORMAL);

let red = 0;
let next = 0;
const one = (n) =>
  new Promise((done) => {
    const began = Date.now();
    let said = '';
    // written as it comes: a run that hangs has to show how far it got
    const log = logs && join(logs, `${String(n).padStart(2, '0')}.log`);
    if (log) writeFileSync(log, '');
    const hear = (d) => {
      said += d;
      if (log) appendFileSync(log, d);
    };
    const p = spawn(
      command[0],
      command.slice(1).map((a) => a.replace('{n}', String(n))),
      { detached: !WIN },
    );
    const late = setTimeout(() => {
      hear(`\nError: no end after ${limit} s, stopped\n`);
      if (WIN) execFile('taskkill', ['/PID', String(p.pid), '/T', '/F'], () => {});
      else process.kill(-p.pid, 'SIGKILL');
    }, limit * 1000);
    p.stdout.on('data', hear);
    p.stderr.on('data', hear);
    p.on('close', (code) => {
      clearTimeout(late);
      if (code !== 0) red++;
      const why = code === 0 ? [] : said.split('\n').filter((l) => /FAIL|Error:|^STATE/.test(l));
      console.log(`${code === 0 ? '  ok ' : ' RED '} run ${n}: ${((Date.now() - began) / 1000).toFixed(1)} s`);
      for (const l of [...new Set(why)].slice(0, 12)) console.log(`        ${l.trim().slice(0, 240)}`);
      done();
    });
  });
const line = async () => {
  while (next < runs) await one(++next);
};
await Promise.all(Array.from({ length: copies }, line));
console.log(`\n${red} of ${runs} red (${cores} cores${share ? "' time" : ''}, ${copies} at a time)`);
process.exit(red ? 1 : 0);
