// Placeholders are filled by official-update.js. Quit the official client, run the downloaded installer, then reopen.
var exe = __EXE_JSON__;
var installer = __INSTALLER_JSON__;
var resources = __RESOURCES_JSON__;
var installDir = __INSTALL_DIR_JSON__;
if (installDir.length > 3) installDir = installDir.replace(/[\\\/]+$/, '');
var logPath = __LOG_JSON__;
var fso = new ActiveXObject('Scripting.FileSystemObject');
var sh = new ActiveXObject('WScript.Shell');
var wmi = GetObject('winmgmts:\\\\.\\root\\cimv2');
function z(n) { return (n < 10 ? '0' : '') + n; }
function stamp() { var d = new Date(); return d.getFullYear() + '-' + z(d.getMonth() + 1) + '-' + z(d.getDate()) + 'T' + z(d.getHours()) + ':' + z(d.getMinutes()) + ':' + z(d.getSeconds()); }
function log(m) { var f = fso.OpenTextFile(logPath, 8, true); f.WriteLine(stamp() + ' ' + m); f.Close(); }
function samePath(a, b) { return String(a || '').replace(/\//g, '\\').toLowerCase() === String(b || '').replace(/\//g, '\\').toLowerCase(); }
function pids() { var out = []; var e = new Enumerator(wmi.ExecQuery("SELECT ProcessId, ExecutablePath FROM Win32_Process WHERE Name = 'DeepSeek Harness.exe'")); for (; !e.atEnd(); e.moveNext()) { var p = e.item(); if (samePath(p.ExecutablePath, exe)) out.push(p.ProcessId); } return out; }
function killHarness(waitMs) {
  var list = pids();
  for (var i = 0; i < list.length; i++) sh.Run('taskkill.exe /F /PID ' + list[i], 0, true);
  var deadline = new Date().getTime() + (waitMs || 10000);
  var left = list;
  while (new Date().getTime() < deadline) {
    left = pids();
    if (left.length === 0) break;
    WScript.Sleep(200);
  }
  return { initial: list, left: left };
}
function fileSize(fp) { if (!fso.FileExists(fp)) return -1; return fso.GetFile(fp).Size; }
function fileStamp(fp) { if (!fso.FileExists(fp)) return ''; return String(fso.GetFile(fp).DateLastModified); }
var updateLock = resources + '\\dsh-purge-official-updating.lock';
function acquireLock() {
  try {
    var lf = fso.CreateTextFile(updateLock, true);
    lf.WriteLine(stamp());
    lf.Close();
  } catch (lockErr) { log('lock-write ' + (lockErr && lockErr.message ? lockErr.message : lockErr)); }
}
function releaseLock() {
  try {
    if (fso.FileExists(updateLock)) fso.DeleteFile(updateLock, true);
  } catch (unlockErr) { log('lock-clear ' + (unlockErr && unlockErr.message ? unlockErr.message : unlockErr)); }
}
log('update-begin');
acquireLock();
try {
  WScript.Sleep(800);
  var stopped = killHarness(20000);
  log('pids ' + stopped.initial.join(','));
  log('left ' + stopped.left.length);
  var asar = resources + '\\app.asar';
  var bak = asar + '.bak';
  var appDir = resources + '\\app';
  var movedApp = false;
  var prev = '';
  if (fso.FolderExists(appDir)) {
    prev = appDir + '.dsh-purge-prev';
    if (fso.FolderExists(prev)) prev = appDir + '.dsh-purge-prev-' + (new Date().getTime());
    for (var n = 0; n < 40; n++) {
      try { fso.MoveFolder(appDir, prev); movedApp = true; log('moved-app'); break; }
      catch (moveErr) { log('move-app ' + (moveErr && moveErr.message ? moveErr.message : moveErr)); WScript.Sleep(250); }
    }
  }
  var copiedAsar = false;
  if (!fso.FileExists(asar) && fso.FileExists(bak)) {
    try { fso.CopyFile(bak, asar, true); copiedAsar = true; log('restored-asar'); }
    catch (restoreErr) { log('restore-asar ' + (restoreErr && restoreErr.message ? restoreErr.message : restoreErr)); }
  }
  var exeBeforeSize = fileSize(exe);
  var exeBeforeStamp = fileStamp(exe);
  var asarBeforeSize = fileSize(asar);
  function runInstaller(updated) {
    var args = updated ? ' --updated /S /D=' : ' /S /D=';
    return sh.Run('"' + installer + '"' + args + installDir, 0, true);
  }
  var code = runInstaller(true);
  log('installer ' + code);
  var exeChanged = fileSize(exe) !== exeBeforeSize || fileStamp(exe) !== exeBeforeStamp;
  var asarChanged = fileSize(asar) !== asarBeforeSize;
  var ok = exeChanged || asarChanged;
  log('changed exe=' + exeChanged + ' asar=' + asarChanged);
  if (!ok) {
    code = runInstaller(false);
    log('installer-plain ' + code);
    exeChanged = fileSize(exe) !== exeBeforeSize || fileStamp(exe) !== exeBeforeStamp;
    asarChanged = fileSize(asar) !== asarBeforeSize;
    ok = exeChanged || asarChanged;
    log('changed-plain exe=' + exeChanged + ' asar=' + asarChanged);
  }
  if (!ok) {
    // Ensure no stray client process holds app.asar or resources\app during rollback.
    var stray = killHarness(10000);
    if (stray.initial.length > 0) log('rollback-killed ' + stray.initial.join(',') + ' left=' + stray.left.length);
    if (copiedAsar && fso.FileExists(asar)) {
      var rehid = false;
      var lastHideErr = '';
      for (var r = 0; r < 10; r++) {
        try { fso.DeleteFile(asar, true); rehid = true; log('rehid-asar'); break; }
        catch (hideErr) {
          lastHideErr = hideErr && hideErr.message ? hideErr.message : String(hideErr);
          if (r === 3) killHarness(5000);
          WScript.Sleep(300);
        }
      }
      if (!rehid) log('rehid-asar ' + lastHideErr);
    }
    // Atomically swap any recreated resources\app aside before moving prev back,
    // avoiding a long in-place DeleteFolder window where desktop-runtime.json is missing.
    if (movedApp && prev && fso.FolderExists(prev)) {
      var stale = '';
      if (fso.FolderExists(appDir)) {
        stale = appDir + '.dsh-purge-stale-' + (new Date().getTime());
        var movedStale = false;
        for (var s = 0; s < 20; s++) {
          try { fso.MoveFolder(appDir, stale); movedStale = true; log('moved-recreated-app'); break; }
          catch (staleErr) { WScript.Sleep(250); }
        }
        if (!movedStale) {
          stale = '';
          try { fso.DeleteFolder(appDir, true); log('cleared-recreated-app'); }
          catch (clearErr) { log('cleared-recreated-app ' + (clearErr && clearErr.message ? clearErr.message : clearErr)); }
        }
      }
      if (!fso.FolderExists(appDir)) {
        try { fso.MoveFolder(prev, appDir); log('restored-app'); }
        catch (backErr) { log('restored-app ' + (backErr && backErr.message ? backErr.message : backErr)); }
      }
      if (stale && fso.FolderExists(stale)) {
        try { fso.DeleteFolder(stale, true); log('deleted-stale-app'); }
        catch (delErr) { log('deleted-stale-app ' + (delErr && delErr.message ? delErr.message : delErr)); }
      }
    }
    releaseLock();
    try { sh.Environment('PROCESS').Remove('ELECTRON_RUN_AS_NODE'); } catch (ignore) {}
    sh.Run('"' + exe + '"', 1, false);
    log('started-old');
  } else {
    if (!movedApp && fso.FolderExists(appDir)) log('move-app-failed');
    try {
      var marker = fso.CreateTextFile(resources + '\\dsh-purge-reapply-asar', true);
      marker.WriteLine('1');
      marker.Close();
      log('marker');
    } catch (markerErr) { log('marker ' + (markerErr && markerErr.message ? markerErr.message : markerErr)); }
    releaseLock();
    try { sh.Environment('PROCESS').Remove('ELECTRON_RUN_AS_NODE'); } catch (ignore2) {}
    sh.Run('"' + exe + '"', 1, false);
    log('started');
  }
} finally {
  releaseLock();
}
