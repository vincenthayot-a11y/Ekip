// Script Google d'Ekip (projet Apps Script « Planning restaurant »).
// À coller en entier dans l'éditeur, puis : Déployer > Gérer les déploiements >
// Modifier (crayon) > Version : Nouvelle version > Déployer. L'adresse ne change pas.

var FILE_NAME = 'planning_restaurant_data.json';
var BACKUP_FOLDER = 'Ekip sauvegardes';
var BACKUP_PREFIX = 'ekip-backup-';
var BACKUP_MAX = 30;

function getDataFile() {
  var files = DriveApp.getFilesByName(FILE_NAME);
  return files.hasNext() ? files.next() : null;
}

function readText(file) {
  return (file && file.getBlob().getDataAsString()) || '{}';
}

function doGet(e) {
  try {
    var data = JSON.parse(readText(getDataFile()));
    if (((e && e.parameter) || {}).action === 'meta') {
      var b = listBackups();
      return respond({
        meta: true, _ts: data._ts || 0, empty: !data.emps,
        backups: b.length, lastBackup: b.length ? dateOfBackup(b[b.length - 1]) : ''
      });
    }
    return respond(data);
  } catch (err) {
    return respond({ error: err.toString() });
  }
}

function doPost(e) {
  var lock = LockService.getScriptLock();
  try {
    lock.waitLock(20000);
    var data = JSON.parse(e.postData.contents);
    // Test de connexion : ne touche jamais aux données.
    if (data._probe) return respond({ ok: true, probe: true });

    if (!data.emps || !data.emps.length || !data.pl || !data.daily) {
      return respond({ ok: false, error: 'Envoi refusé : données incomplètes.' });
    }
    var file = getDataFile();
    var oldText = readText(file);
    var old = JSON.parse(oldText);
    var newText = JSON.stringify(data);

    if (old.emps) {
      var base = ((e && e.parameter) || {}).base;
      if (base === undefined) {
        return respond({ ok: false, error: 'Version d\'Ekip trop ancienne : recharge la page.' });
      }
      // Modifié par un autre appareil depuis sa dernière lecture.
      if (String(old._ts || 0) !== String(base)) return respond({ ok: false, conflict: true });
      if (newText.length < oldText.length / 2 || data.emps.length < old.emps.length / 2) {
        return respond({ ok: false, error: 'Envoi refusé : plus de la moitié des données disparaîtrait.' });
      }
      backupOfTheDay(oldText);
    }
    if (file) file.setContent(newText);
    else DriveApp.createFile(FILE_NAME, newText, MimeType.PLAIN_TEXT);
    return respond({ ok: true });
  } catch (err) {
    return respond({ ok: false, error: err.toString() });
  } finally {
    lock.releaseLock();
  }
}

// Avant le premier enregistrement de la journée, garde une copie des données.
// Si la copie échoue, l'enregistrement est refusé (Ekip réessaie tout seul).
function backupOfTheDay(text) {
  var name = BACKUP_PREFIX +
    Utilities.formatDate(new Date(), 'America/Martinique', 'yyyy-MM-dd') + '.json';
  var folder = backupFolder(true);
  if (folder.getFilesByName(name).hasNext()) return;
  folder.createFile(name, text, MimeType.PLAIN_TEXT);
  var b = listBackups();
  for (var i = 0; i < b.length - BACKUP_MAX; i++) {
    var old = folder.getFilesByName(b[i]);
    while (old.hasNext()) old.next().setTrashed(true);
  }
}

function backupFolder(create) {
  var it = DriveApp.getFoldersByName(BACKUP_FOLDER);
  if (it.hasNext()) return it.next();
  return create ? DriveApp.createFolder(BACKUP_FOLDER) : null;
}

// Noms des copies, de la plus ancienne à la plus récente.
function listBackups() {
  var folder = backupFolder(false), names = [];
  if (!folder) return names;
  var it = folder.getFiles();
  while (it.hasNext()) {
    var n = it.next().getName();
    if (n.indexOf(BACKUP_PREFIX) === 0) names.push(n);
  }
  return names.sort();
}

function dateOfBackup(name) {
  return name.replace(BACKUP_PREFIX, '').replace('.json', '');
}

function respond(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
