const http = require('http');
const fs = require('fs');
const path = require('path');
const os = require('os');
const dns = require('dns');
const crypto = require('crypto');
const { execFile } = require('child_process');
const { URL } = require('url');

const PORT = Number(process.env.PORT) || 3000;
const HOST = process.env.HOST || '0.0.0.0';
const ADMIN_PIN = process.env.ADMIN_PIN || '1234';
const ALLOW_REMOTE_ADMIN = String(process.env.ALLOW_REMOTE_ADMIN || '').toLowerCase() === 'true';

const DATA_DIR = path.join(__dirname, 'data');
const QUESTIONS_FILE = path.join(DATA_DIR, 'questions.json');
const ROSTER_FILE = path.join(DATA_DIR, 'roster.json');
const PC_MAP_FILE = path.join(DATA_DIR, 'pc-map.json');
const RESULTS_FILE = path.join(DATA_DIR, 'results.json');
const ADMIN_HTML = path.join(__dirname, 'server-admin', 'admin.html');
const STUDENT_HTML = path.join(__dirname, 'client', 'student.html');
const SHARED_CSS = path.join(__dirname, 'shared', 'styles.css');

const EXAM_CATALOG = {
  ehliyet: {
    id: 'ehliyet',
    name: 'Trafik Bilgisi (MEB Ehliyet)',
    shortName: 'Trafik / Ehliyet',
    defaultTitle: 'T.C. MEB MTSK (Ehliyet) e-Sınavı',
    durationMinutes: 45,
    passScore: 70,
    file: path.join(DATA_DIR, 'questions.json'),
    categories: ['Trafik ve Çevre', 'İlk Yardım', 'Araç Tekniği', 'Trafik Adabı'],
    weights: [
      ['Trafik ve Çevre', 0.40],
      ['İlk Yardım', 0.25],
      ['Araç Tekniği', 0.20],
      ['Trafik Adabı', 0.15]
    ]
  },
  bilgisayar_donanimi: {
    id: 'bilgisayar_donanimi',
    name: 'Bilgisayar Donanımı',
    shortName: 'Bilgisayar Donanımı',
    defaultTitle: 'T.C. MEB — Bilgisayar Donanımı e-Sınavı',
    durationMinutes: 40,
    passScore: 50,
    file: path.join(DATA_DIR, 'questions-donanim.json'),
    categories: [
      'Temel Bileşenler (CPU/Anakart)',
      'Bellek ve Depolama',
      'Giriş/Çıkış ve Bağlantılar',
      'BIOS, Güç ve Bakım'
    ],
    weights: [
      ['Temel Bileşenler (CPU/Anakart)', 0.25],
      ['Bellek ve Depolama', 0.25],
      ['Giriş/Çıkış ve Bağlantılar', 0.25],
      ['BIOS, Güç ve Bakım', 0.25]
    ]
  },
  bilgisayar_yazilimi: {
    id: 'bilgisayar_yazilimi',
    name: 'Bilgisayar Yazılımı',
    shortName: 'Bilgisayar Yazılımı',
    defaultTitle: 'T.C. MEB — Bilgisayar Yazılımı e-Sınavı',
    durationMinutes: 40,
    passScore: 50,
    file: path.join(DATA_DIR, 'questions-yazilim.json'),
    categories: [
      'İşletim Sistemleri',
      'Algoritma ve Programlama',
      'Veritabanı ve Web',
      'Ağ ve Bilgi Güvenliği'
    ],
    weights: [
      ['İşletim Sistemleri', 0.25],
      ['Algoritma ve Programlama', 0.25],
      ['Veritabanı ve Web', 0.25],
      ['Ağ ve Bilgi Güvenliği', 0.25]
    ]
  },
  mesleki_gelisim: {
    id: 'mesleki_gelisim',
    name: 'Mesleki Gelişim Atölyesi',
    shortName: 'Mesleki Gelişim',
    defaultTitle: 'T.C. MEB — Mesleki Gelişim Atölyesi e-Sınavı',
    durationMinutes: 40,
    passScore: 50,
    file: path.join(DATA_DIR, 'questions-mesleki.json'),
    categories: [
      'İş Sağlığı ve Güvenliği',
      'İş Etiği ve Ahilik',
      'İletişim ve Girişimcilik',
      'Çevre, Kalite ve Planlama'
    ],
    weights: [
      ['İş Sağlığı ve Güvenliği', 0.25],
      ['İş Etiği ve Ahilik', 0.25],
      ['İletişim ve Girişimcilik', 0.25],
      ['Çevre, Kalite ve Planlama', 0.25]
    ]
  }
};

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

function loadQuestionsFromFile(filePath) {
  try {
    if (!fs.existsSync(filePath)) return [];
    const raw = fs.readFileSync(filePath, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function loadAllQuestionBanks() {
  const banks = {};
  for (const key of Object.keys(EXAM_CATALOG)) {
    banks[key] = loadQuestionsFromFile(EXAM_CATALOG[key].file);
  }
  return banks;
}

function saveQuestionsForType(examType, list) {
  const meta = EXAM_CATALOG[examType] || EXAM_CATALOG.ehliyet;
  fs.writeFileSync(meta.file, JSON.stringify(list, null, 2), 'utf8');
}

function loadRoster() {
  try {
    if (!fs.existsSync(ROSTER_FILE)) return [];
    const raw = fs.readFileSync(ROSTER_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveRoster(list) {
  fs.writeFileSync(ROSTER_FILE, JSON.stringify(list, null, 2), 'utf8');
}

function loadPcMap() {
  try {
    if (!fs.existsSync(PC_MAP_FILE)) return {};
    const raw = fs.readFileSync(PC_MAP_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
  } catch {
    return {};
  }
}

function savePcMap(mapObj) {
  try {
    fs.writeFileSync(PC_MAP_FILE, JSON.stringify(mapObj, null, 2), 'utf8');
  } catch {}
}

let pcMap = loadPcMap();

function rememberIpSeat(ip, seatNo) {
  if (!ip || isLoopbackIp(ip)) return;
  const cleanSeat = String(seatNo || '').trim().slice(0, 40);
  if (!cleanSeat || isGenericPcUsername(cleanSeat) || /^IP-/i.test(cleanSeat)) return;
  if (pcMap[ip] !== cleanSeat) {
    pcMap[ip] = cleanSeat;
    savePcMap(pcMap);
  }
}

const GENERIC_PC_USERNAMES = new Set([
  'admin', 'administrator', 'localadmin', 'sysadmin', 'btadmin', 'labadmin', 'superadmin',
  'yonetici', 'yönetici', 'ogretmen', 'öğretmen', 'teacher', 'mudur', 'müdür',
  'root', 'user', 'kullanici', 'kullanıcı',
  'ogrenci', 'öğrenci', 'student', 'guest', 'misafir', 'default',
  'defaultuser0', 'windows', 'pc', 'lab', 'sinav', 'sınav', 'meb', 'system'
]);

function stripDomainPrefix(name) {
  const s = String(name || '').trim();
  if (!s) return { domain: '', user: '' };
  const idx = s.lastIndexOf('\\');
  if (idx >= 0) {
    return { domain: s.slice(0, idx).trim(), user: s.slice(idx + 1).trim() };
  }
  return { domain: '', user: s };
}

function isGenericPcUsername(name) {
  const { user } = stripDomainPrefix(name);
  const n = user.toLowerCase();
  if (!n) return true;
  if (GENERIC_PC_USERNAMES.has(n)) return true;
  if (/^(?:local|sys|bt|lab|pc|okul|sinav|sınav)?[\s_-]*admin(?:istrator)?[\s_-]*(?:pc|lab|bt|\d*)$/i.test(n)) return true;
  if (/^y[oö]netici[\s_-]*\d*$/i.test(n)) return true;
  if (/^[oö][gğ]retmen[\s_-]*\d*$/i.test(n)) return true;
  if (/^(?:user|kullanici|kullanıcı|guest|misafir|default)[\s_-]*\d*$/i.test(n)) return true;
  return false;
}

function getLocalOsUsername() {
  try {
    const info = os.userInfo();
    if (info && info.username) return String(info.username).trim();
  } catch {}
  return String(process.env.USERNAME || process.env.USER || os.hostname() || 'LOCAL-PC').trim();
}

function resolveClientHostname(ip) {
  return new Promise((resolve) => {
    if (!ip || isLoopbackIp(ip)) return resolve('');
    let done = false;
    const timer = setTimeout(() => {
      if (!done) { done = true; resolve(''); }
    }, 300);
    dns.reverse(ip, (err, hostnames) => {
      if (done) return;
      done = true;
      clearTimeout(timer);
      if (err || !Array.isArray(hostnames) || !hostnames[0]) return resolve('');
      resolve(String(hostnames[0]).split('.')[0]);
    });
  });
}

function resolveNetbiosClientInfo(ip) {
  return new Promise((resolve) => {
    if (!ip || isLoopbackIp(ip) || process.platform !== 'win32') {
      return resolve({ userName: '', computerName: '' });
    }
    execFile('nbtstat', ['-A', ip], { timeout: 600, windowsHide: true }, (err, stdout) => {
      if (err || !stdout) return resolve({ userName: '', computerName: '' });
      const lines = String(stdout).split(/\r?\n/);
      let computerName = '';
      let userName = '';
      for (const line of lines) {
        const m = line.match(/^\s*([^\s<]+)\s+<([0-9A-Fa-f]{2})>\s+(?:UNIQUE|BENZERS[İI]Z|TEKL[İI])/i);
        if (!m) continue;
        const name = m[1].trim();
        const code = m[2].toUpperCase();
        if (code === '00' && !computerName) computerName = name;
        if (code === '03' && name.toUpperCase() !== computerName.toUpperCase()) userName = name;
      }
      resolve({ userName, computerName });
    });
  });
}

async function resolveLanClientInfo(ip) {
  const nb = await resolveNetbiosClientInfo(ip);
  const rdns = nb.computerName ? '' : await resolveClientHostname(ip);
  return {
    userName: nb.userName || '',
    computerName: nb.computerName || rdns || ''
  };
}

function findRosterByKey(value) {
  const key = normalizeSeat(value);
  if (!key) return null;
  return roster.find((r) => normalizeSeat(r.pcUsername) === key) || null;
}

function findRosterEntry(pcUsername, hostName, ip) {
  const candidates = [pcUsername, hostName, ip]
    .map((v) => normalizeSeat(v))
    .filter(Boolean);
  for (const key of candidates) {
    const found = roster.find((r) => normalizeSeat(r.pcUsername) === key);
    if (found) return found;
  }
  return null;
}

async function resolveClientSeatIdentity(rawPc, rawHost, ip, clientCookieId = '') {
  const parsedPc = stripDomainPrefix(String(rawPc || '').trim().slice(0, 40));
  let pcCand = parsedPc.user;
  let hostCand = String(rawHost || '').trim().slice(0, 40);
  // If Windows sent DOMAIN\admin (e.g. PC05\admin), recover PC05 as hostCand
  if (!hostCand && parsedPc.domain && !isGenericPcUsername(parsedPc.domain)) {
    hostCand = parsedPc.domain;
  }
  const mappedSeat = !isLoopbackIp(ip) ? String(pcMap[ip] || '').trim().slice(0, 40) : '';

  // Auto-learn IP -> PC username whenever a real PC username arrives from client-baslat.bat or ?pc=PC14
  if (!isLoopbackIp(ip) && pcCand && !isGenericPcUsername(pcCand) && !/^IP-/i.test(pcCand)) {
    rememberIpSeat(ip, pcCand);
  }

  if (isLoopbackIp(ip)) {
    if (!pcCand) {
      const localUser = stripDomainPrefix(getLocalOsUsername()).user;
      if (!isGenericPcUsername(localUser)) pcCand = localUser;
    }
    if (!hostCand) {
      const localHost = String(os.hostname() || '').trim().slice(0, 40);
      if (!isGenericPcUsername(localHost)) hostCand = localHost;
    }
  } else if ((!pcCand || isGenericPcUsername(pcCand)) && !mappedSeat) {
    const lan = await resolveLanClientInfo(ip);
    if ((!pcCand || isGenericPcUsername(pcCand)) && lan.userName && !isGenericPcUsername(lan.userName)) {
      pcCand = lan.userName;
    }
    if ((!hostCand || isGenericPcUsername(hostCand)) && lan.computerName && !isGenericPcUsername(lan.computerName)) {
      hostCand = lan.computerName;
    }
  }

  const effectivePc = (pcCand && !isGenericPcUsername(pcCand)) ? pcCand : mappedSeat;

  // 1. Direct roster match by specific PC username / remembered IP-seat, then non-generic host, then IP
  const rosterByPc = effectivePc ? findRosterByKey(effectivePc) : null;
  if (rosterByPc) {
    rememberIpSeat(ip, rosterByPc.pcUsername);
    return { seatNo: rosterByPc.pcUsername, hostName: hostCand, matchedEntry: rosterByPc };
  }
  const rosterByHost = hostCand && !isGenericPcUsername(hostCand) ? findRosterByKey(hostCand) : null;
  if (rosterByHost) {
    rememberIpSeat(ip, rosterByHost.pcUsername);
    return { seatNo: rosterByHost.pcUsername, hostName: hostCand, matchedEntry: rosterByHost };
  }
  const rosterByIp = !isLoopbackIp(ip) ? findRosterByKey(ip) : null;
  if (rosterByIp) {
    return { seatNo: rosterByIp.pcUsername, hostName: hostCand, matchedEntry: rosterByIp };
  }

  // 2. No roster entry: prefer specific PC username or remembered IP-seat, then non-generic host.
  //    NEVER fall back to generic "admin" on LAN or localhost!
  let seatNo = '';
  if (effectivePc) {
    seatNo = effectivePc;
  } else if (hostCand && !isGenericPcUsername(hostCand)) {
    seatNo = hostCand;
  } else if (isLoopbackIp(ip)) {
    const shortTag = clientCookieId ? clientCookieId.replace(/^cli_/, '').slice(0, 4).toUpperCase() : '01';
    seatNo = `LOCAL-${shortTag}`;
  } else {
    seatNo = `IP-${ip}`;
  }

  return { seatNo, hostName: hostCand, matchedEntry: null };
}

function generateFallbackTc(seed) {
  const hash = crypto.createHash('sha256').update(String(seed) + ':' + examState.sessionId).digest('hex');
  const digits = BigInt('0x' + hash.slice(0, 12)).toString().padStart(9, '0').slice(0, 9);
  return '90' + digits;
}

function syncConnectedStudentsWithRoster() {
  let changed = false;
  for (const student of examState.students.values()) {
    if (student.status === 'finished') continue;
    const match = findRosterEntry(student.pcUsername || student.seatNo, student.hostName || '', student.ip);
    if (match) {
      const infoChanged =
        student.fullName !== match.fullName ||
        student.tcNo !== match.tcNo ||
        !student.rosterMatched ||
        normalizeSeat(student.seatNo) !== normalizeSeat(match.pcUsername);
      if (infoChanged) {
        student.seatNo = match.pcUsername;
        student.pcUsername = match.pcUsername;
        student.fullName = match.fullName;
        student.tcNo = match.tcNo;
        student.rosterMatched = true;
        changed = true;
        broadcastStudent(student.id, 'identity_updated', buildStudentSyncPayload(student));
      }
    } else if (student.status === 'waiting' && student.rosterMatched) {
      // Roster entry was removed while waiting -> keep client in waiting with its PC username
      student.rosterMatched = false;
      student.fullName = student.seatNo;
      student.tcNo = generateFallbackTc(`${student.seatNo}@${student.ip}`);
      changed = true;
      broadcastStudent(student.id, 'identity_updated', buildStudentSyncPayload(student));
    }
  }
  return changed;
}

function resolvePublicBaseUrl(req, urlObj) {
  const override = String(urlObj.searchParams.get('serverUrl') || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[^/\s]+/i.test(override)) return override;
  const hostHeader = String((req.headers && req.headers.host) || '').trim();
  const isLocalHost = !hostHeader || /^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(hostHeader);
  if (isLocalHost) {
    const lans = getLanUrls();
    if (lans.length > 0) return lans[0];
    return `http://localhost:${PORT}`;
  }
  return `http://${hostHeader}`;
}

function loadResultsHistory() {
  try {
    if (!fs.existsSync(RESULTS_FILE)) return [];
    const raw = fs.readFileSync(RESULTS_FILE, 'utf8');
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function appendResultRecord(record) {
  const history = loadResultsHistory();
  history.unshift(record);
  fs.writeFileSync(RESULTS_FILE, JSON.stringify(history.slice(0, 200), null, 2), 'utf8');
}

const questionBanks = loadAllQuestionBanks();
let questions = questionBanks.ehliyet || [];
let roster = loadRoster();
const adminTokens = new Set();
const adminClients = new Set(); // SSE responses
const studentStreams = new Map(); // studentId -> Set<res>

function getActiveExamMeta() {
  return EXAM_CATALOG[examState.config.examType] || EXAM_CATALOG.ehliyet;
}

function getExamCatalogPayload() {
  return Object.values(EXAM_CATALOG).map((m) => ({
    id: m.id,
    name: m.name,
    shortName: m.shortName,
    defaultTitle: m.defaultTitle,
    durationMinutes: m.durationMinutes,
    passScore: m.passScore,
    categories: m.categories,
    questionCount: (questionBanks[m.id] || []).length
  }));
}

const examState = {
  sessionId: crypto.randomUUID(),
  status: 'waiting', // 'waiting' | 'running' | 'paused' | 'finished'
  config: {
    examType: 'ehliyet',
    examTypeName: EXAM_CATALOG.ehliyet.name,
    examTitle: EXAM_CATALOG.ehliyet.defaultTitle,
    salonName: 'e-Sınav Salonu - 01',
    durationMinutes: EXAM_CATALOG.ehliyet.durationMinutes,
    passScore: EXAM_CATALOG.ehliyet.passScore,
    questionCount: Math.min(20, Math.max(1, questions.length || 20)),
    shuffleQuestions: true,
    showReviewAfterExam: true,
    allowLateJoin: true
  },
  startedAt: null,
  endsAt: null,
  remainingSeconds: 45 * 60,
  activeQuestions: [], // Snapshot of selected questions for this session
  students: new Map(), // studentId -> student object
  finishedLocks: {
    studentIds: new Set(),
    tcNos: new Set(),
    seatNos: new Set(),
    hostNames: new Set(),
    clientIds: new Set(),
    ips: new Set()
  }
};

function normalizeSeat(seat) {
  return String(seat || '').trim().toLowerCase().replace(/\s+/g, ' ');
}

function isLoopbackIp(ip) {
  return ip === '127.0.0.1' || ip === '::1' || ip === 'localhost' || ip === '::ffff:127.0.0.1';
}

function getServerLocalIpSet() {
  const ips = new Set(['127.0.0.1', '::1', 'localhost']);
  const nets = os.networkInterfaces();
  for (const name of Object.keys(nets)) {
    for (const net of nets[name] || []) {
      if (net && net.address) {
        ips.add(String(net.address).replace(/^::ffff:/, ''));
      }
    }
  }
  return ips;
}

function isServerLocalIp(ip) {
  const clean = String(ip || '').replace(/^::ffff:/, '').trim();
  if (!clean) return false;
  if (isLoopbackIp(clean)) return true;
  return getServerLocalIpSet().has(clean);
}

function isAdminClientAllowed(req) {
  if (ALLOW_REMOTE_ADMIN) return true;
  const rawSocketIp = (req.socket && req.socket.remoteAddress || '').replace(/^::ffff:/, '');
  return isServerLocalIp(rawSocketIp);
}

function parseCookies(req) {
  const out = {};
  const raw = req.headers && req.headers.cookie;
  if (!raw) return out;
  for (const part of raw.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      const k = part.slice(0, idx).trim();
      const v = part.slice(idx + 1).trim();
      try {
        out[k] = decodeURIComponent(v);
      } catch {
        out[k] = v;
      }
    }
  }
  return out;
}

function buildFinishCookieHeaders(student, req) {
  const cookies = req ? parseCookies(req) : {};
  const cid = (student && student.clientCookieId) || cookies.meb_client_id || ('cli_' + crypto.randomBytes(12).toString('hex'));
  if (student && !student.clientCookieId) student.clientCookieId = cid;
  const list = [
    `meb_client_id=${encodeURIComponent(cid)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`,
    `meb_finished_session=${encodeURIComponent(examState.sessionId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`
  ];
  return { 'Set-Cookie': list };
}

function lockFinishedStudent(student, req = null) {
  if (!student) return;
  student.unlockedByAdmin = false;
  if (student.id) examState.finishedLocks.studentIds.add(student.id);
  if (student.tcNo && student.tcNo !== '-') examState.finishedLocks.tcNos.add(student.tcNo);
  if (student.seatNo) examState.finishedLocks.seatNos.add(normalizeSeat(student.seatNo));
  if (student.pcUsername) examState.finishedLocks.seatNos.add(normalizeSeat(student.pcUsername));
  if (student.hostName && !isGenericPcUsername(student.hostName)) {
    examState.finishedLocks.hostNames.add(normalizeSeat(student.hostName));
  }
  if (student.clientCookieId) examState.finishedLocks.clientIds.add(student.clientCookieId);
  if (student.ip && !isLoopbackIp(student.ip)) examState.finishedLocks.ips.add(student.ip);

  if (req) {
    const cookies = parseCookies(req);
    if (cookies.meb_client_id) {
      examState.finishedLocks.clientIds.add(cookies.meb_client_id);
    }
    const reqIp = getClientIp(req);
    if (reqIp && !isLoopbackIp(reqIp)) {
      examState.finishedLocks.ips.add(reqIp);
    }
  }
}

function unlockFinishedStudent(student) {
  if (!student) return;
  if (student.id) examState.finishedLocks.studentIds.delete(student.id);
  if (student.tcNo) examState.finishedLocks.tcNos.delete(student.tcNo);
  if (student.seatNo) examState.finishedLocks.seatNos.delete(normalizeSeat(student.seatNo));
  if (student.pcUsername) examState.finishedLocks.seatNos.delete(normalizeSeat(student.pcUsername));
  if (student.hostName) examState.finishedLocks.hostNames.delete(normalizeSeat(student.hostName));
  if (student.clientCookieId) examState.finishedLocks.clientIds.delete(student.clientCookieId);
  if (student.ip) examState.finishedLocks.ips.delete(student.ip);
}

function clearFinishedLocks() {
  examState.finishedLocks.studentIds.clear();
  examState.finishedLocks.tcNos.clear();
  examState.finishedLocks.seatNos.clear();
  examState.finishedLocks.hostNames.clear();
  examState.finishedLocks.clientIds.clear();
  examState.finishedLocks.ips.clear();
}

function findFinishedStudentForRequest(req, tcNo = '', seatNo = '', studentId = '', hostName = '') {
  const cookies = parseCookies(req);
  const clientCookieId = cookies.meb_client_id || '';
  const finishedSessionCookie = cookies.meb_finished_session || '';
  const ip = getClientIp(req);
  const normSeat = seatNo ? normalizeSeat(seatNo) : '';
  const normHost = hostName && !isGenericPcUsername(hostName) ? normalizeSeat(hostName) : '';

  // Allow explicitly admin-unlocked active student to bypass stale finishedSessionCookie
  let explicitlyUnlocked = false;
  if (finishedSessionCookie === examState.sessionId) {
    for (const s of examState.students.values()) {
      if (s.status !== 'finished' && s.unlockedByAdmin) {
        if (
          (studentId && s.id === studentId) ||
          (clientCookieId && s.clientCookieId === clientCookieId) ||
          (normSeat && normalizeSeat(s.seatNo) === normSeat) ||
          (!isLoopbackIp(ip) && s.ip === ip)
        ) {
          explicitlyUnlocked = true;
          break;
        }
      }
    }
  }

  const cookieSessionLocked = !explicitlyUnlocked && finishedSessionCookie === examState.sessionId;
  const isLocked =
    cookieSessionLocked ||
    (studentId && examState.finishedLocks.studentIds.has(studentId)) ||
    (tcNo && examState.finishedLocks.tcNos.has(tcNo)) ||
    (normSeat && examState.finishedLocks.seatNos.has(normSeat)) ||
    (normHost && examState.finishedLocks.hostNames.has(normHost)) ||
    (clientCookieId && examState.finishedLocks.clientIds.has(clientCookieId)) ||
    (!isLoopbackIp(ip) && examState.finishedLocks.ips.has(ip));

  if (!isLocked) return null;

  for (const s of examState.students.values()) {
    if (s.status !== 'finished') continue;
    if (
      (studentId && s.id === studentId) ||
      (tcNo && s.tcNo === tcNo) ||
      (clientCookieId && s.clientCookieId === clientCookieId) ||
      (normSeat && (normalizeSeat(s.seatNo) === normSeat || normalizeSeat(s.pcUsername) === normSeat)) ||
      (normHost && s.hostName && normalizeSeat(s.hostName) === normHost) ||
      (!isLoopbackIp(ip) && s.ip === ip)
    ) {
      return s;
    }
  }
  return { lockedWithoutRecord: true };
}

function getRemainingSeconds() {
  if (examState.status === 'running' && examState.endsAt) {
    return Math.max(0, Math.ceil((examState.endsAt - Date.now()) / 1000));
  }
  return Math.max(0, Math.round(examState.remainingSeconds));
}

function sanitizeQuestionForStudent(q, index) {
  return {
    index,
    id: q.id,
    category: q.category,
    text: q.text,
    svg: q.svg || '',
    imageUrl: q.imageUrl || '',
    options: q.options
  };
}

function getStudentQuestionsPayload() {
  return examState.activeQuestions.map((q, idx) => sanitizeQuestionForStudent(q, idx));
}

function gradeStudent(student) {
  const total = examState.activeQuestions.length || 1;
  let correctCount = 0;
  let wrongCount = 0;
  let blankCount = 0;
  const catMap = {};

  const review = examState.activeQuestions.map((q, idx) => {
    const selected = student.answers[idx];
    const isAnswered = selected !== undefined && selected !== null;
    const isCorrect = isAnswered && Number(selected) === Number(q.correctIndex);

    if (!catMap[q.category]) {
      catMap[q.category] = { category: q.category, total: 0, correct: 0, wrong: 0, blank: 0 };
    }
    catMap[q.category].total += 1;

    if (!isAnswered) {
      blankCount += 1;
      catMap[q.category].blank += 1;
    } else if (isCorrect) {
      correctCount += 1;
      catMap[q.category].correct += 1;
    } else {
      wrongCount += 1;
      catMap[q.category].wrong += 1;
    }

    return {
      index: idx,
      id: q.id,
      category: q.category,
      text: q.text,
      svg: q.svg || '',
      imageUrl: q.imageUrl || '',
      options: q.options,
      selectedIndex: isAnswered ? Number(selected) : null,
      correctIndex: Number(q.correctIndex),
      isCorrect,
      explanation: q.explanation || ''
    };
  });

  const score = Math.round((correctCount / total) * 100);
  const passed = score >= Number(examState.config.passScore || 70);

  student.correctCount = correctCount;
  student.wrongCount = wrongCount;
  student.blankCount = blankCount;
  student.score = score;
  student.passed = passed;
  student.categoryBreakdown = Object.values(catMap);
  student.status = 'finished';
  student.finishedAt = student.finishedAt || Date.now();
  student.review = review;
  lockFinishedStudent(student);

  const canRevealReview = Boolean(examState.config.showReviewAfterExam && examState.status === 'finished');

  return {
    totalQuestions: total,
    correctCount,
    wrongCount,
    blankCount,
    score,
    passed,
    passScore: Number(examState.config.passScore || 70),
    finishedAt: student.finishedAt,
    categoryBreakdown: student.categoryBreakdown,
    review: canRevealReview ? review : [],
    reviewLockedUntilExamEnds: Boolean(examState.config.showReviewAfterExam && examState.status !== 'finished')
  };
}

function serializeStudentForAdmin(s) {
  const answeredCount = Object.values(s.answers || {}).filter((v) => v !== null && v !== undefined).length;
  return {
    id: s.id,
    schoolNo: s.schoolNo || s.tcNo || '',
    tcNo: s.tcNo || s.schoolNo || '',
    fullName: s.fullName,
    seatNo: s.seatNo,
    pcUsername: s.pcUsername || s.seatNo,
    ip: s.ip,
    status: s.status,
    rosterMatched: Boolean(s.rosterMatched),
    ready: Boolean(s.ready),
    connected: s.connected,
    joinedAt: s.joinedAt,
    finishedAt: s.finishedAt,
    answeredCount,
    totalQuestions: examState.activeQuestions.length || examState.config.questionCount,
    flaggedCount: (s.flagged || []).length,
    currentQuestion: s.currentQuestion || 0,
    score: s.score,
    correctCount: s.correctCount,
    wrongCount: s.wrongCount,
    blankCount: s.blankCount,
    passed: s.passed,
    categoryBreakdown: s.categoryBreakdown || []
  };
}

function getAdminSnapshot() {
  const studentList = Array.from(examState.students.values())
    .sort((a, b) => String(a.seatNo).localeCompare(String(b.seatNo), 'tr', { numeric: true }));
  const meta = getActiveExamMeta();

  return {
    sessionId: examState.sessionId,
    status: examState.status,
    config: examState.config,
    examCatalog: getExamCatalogPayload(),
    activeExam: {
      id: meta.id,
      name: meta.name,
      shortName: meta.shortName,
      categories: meta.categories
    },
    remainingSeconds: getRemainingSeconds(),
    activeQuestionCount: examState.activeQuestions.length,
    students: studentList.map(serializeStudentForAdmin),
    questions,
    roster,
    serverInfo: {
      port: PORT,
      lanUrls: getLanUrls()
    }
  };
}

function sendSSE(res, event, data) {
  try {
    res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
  } catch {
    // Ignore closed socket
  }
}

function broadcastAdmin(event = 'state') {
  const payload = getAdminSnapshot();
  for (const res of adminClients) {
    sendSSE(res, event, payload);
  }
}

function broadcastStudent(studentId, event, data) {
  const set = studentStreams.get(studentId);
  if (!set) return;
  for (const res of set) {
    sendSSE(res, event, data);
  }
}

function broadcastAllStudents(event, dataOrFn) {
  for (const [studentId, set] of studentStreams.entries()) {
    const student = examState.students.get(studentId);
    const data = typeof dataOrFn === 'function' ? dataOrFn(student) : dataOrFn;
    for (const res of set) {
      sendSSE(res, event, data);
    }
  }
}

function buildStudentSyncPayload(student) {
  const payload = {
    sessionId: examState.sessionId,
    examStatus: examState.status,
    config: examState.config,
    remainingSeconds: getRemainingSeconds(),
    student: {
      id: student.id,
      schoolNo: student.schoolNo || student.tcNo || '',
      tcNo: student.tcNo || student.schoolNo || '',
      fullName: student.fullName,
      seatNo: student.seatNo,
      pcUsername: student.pcUsername || student.seatNo,
      rosterMatched: Boolean(student.rosterMatched),
      ready: Boolean(student.ready),
      status: student.status,
      answers: student.answers,
      flagged: student.flagged,
      currentQuestion: student.currentQuestion
    }
  };

  if (examState.status === 'running' || examState.status === 'paused') {
    if (student.status === 'finished') {
      // Do NOT send answer key (review) while total exam time is still running!
      payload.result = {
        totalQuestions: examState.activeQuestions.length,
        correctCount: student.correctCount,
        wrongCount: student.wrongCount,
        blankCount: student.blankCount,
        score: student.score,
        passed: student.passed,
        passScore: examState.config.passScore,
        finishedAt: student.finishedAt,
        categoryBreakdown: student.categoryBreakdown,
        review: [],
        reviewLockedUntilExamEnds: Boolean(examState.config.showReviewAfterExam)
      };
    } else if (student.status === 'in_exam') {
      payload.questions = getStudentQuestionsPayload();
    }
  } else if (examState.status === 'finished' && student.status === 'finished') {
    payload.result = {
      totalQuestions: examState.activeQuestions.length,
      correctCount: student.correctCount,
      wrongCount: student.wrongCount,
      blankCount: student.blankCount,
      score: student.score,
      passed: student.passed,
      passScore: examState.config.passScore,
      finishedAt: student.finishedAt,
      categoryBreakdown: student.categoryBreakdown,
      review: examState.config.showReviewAfterExam ? student.review : [],
      reviewLockedUntilExamEnds: false
    };
  }

  return payload;
}

function finishExamForAll() {
  examState.status = 'finished';
  examState.remainingSeconds = 0;
  examState.endsAt = null;

  const summaryStudents = [];
  for (const student of examState.students.values()) {
    if (student.status !== 'finished') {
      gradeStudent(student);
    }
    summaryStudents.push(serializeStudentForAdmin(student));
    broadcastStudent(student.id, 'exam_finished', buildStudentSyncPayload(student));
  }

  if (summaryStudents.length > 0) {
    appendResultRecord({
      sessionId: examState.sessionId,
      finishedAt: new Date().toISOString(),
      salonName: examState.config.salonName,
      examTitle: examState.config.examTitle,
      questionCount: examState.activeQuestions.length,
      students: summaryStudents
    });
  }

  broadcastAdmin('state');
}

// Server clock ticker
let lastBroadcastTick = 0;
setInterval(() => {
  if (examState.status !== 'running') return;
  const rem = getRemainingSeconds();
  examState.remainingSeconds = rem;
  if (rem <= 0) {
    finishExamForAll();
    return;
  }
  const now = Date.now();
  if (now - lastBroadcastTick >= 5000) {
    lastBroadcastTick = now;
    broadcastAllStudents('timer_sync', { remainingSeconds: rem, examStatus: examState.status });
    broadcastAdmin('timer_sync');
  }
}, 1000);

function getLanUrls() {
  const ifaces = os.networkInterfaces();
  const urls = [];
  for (const list of Object.values(ifaces)) {
    if (!list) continue;
    for (const info of list) {
      if (info.family === 'IPv4' && !info.internal) {
        urls.push(`http://${info.address}:${PORT}`);
      }
    }
  }
  return urls;
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > 2 * 1024 * 1024) {
        reject(new Error('Payload too large'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (chunks.length === 0) return resolve({});
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString('utf8')));
      } catch {
        reject(new Error('Geçersiz JSON verisi'));
      }
    });
    req.on('error', reject);
  });
}

function sendJson(res, statusCode, obj, extraHeaders = {}) {
  const body = JSON.stringify(obj);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    ...extraHeaders
  });
  res.end(body);
}

function serveFile(res, filePath, contentType) {
  fs.readFile(filePath, (err, content) => {
    if (err) {
      res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end('Dosya bulunamadı');
      return;
    }
    res.writeHead(200, {
      'Content-Type': contentType,
      'Cache-Control': 'no-cache'
    });
    res.end(content);
  });
}

function isAdminAuthorized(req, urlObj) {
  const token = req.headers['x-admin-token'] || urlObj.searchParams.get('token');
  return Boolean(token && adminTokens.has(token));
}

function getClientIp(req) {
  const fwd = req.headers['x-forwarded-for'];
  if (typeof fwd === 'string' && fwd.length > 0) return fwd.split(',')[0].trim();
  return (req.socket && req.socket.remoteAddress || '').replace(/^::ffff:/, '') || '127.0.0.1';
}

function shuffleArray(arr) {
  const copy = [...arr];
  for (let i = copy.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

function selectExamQuestions(allQuestions, count, shuffle, examType = 'ehliyet') {
  const target = Math.min(allQuestions.length, Math.max(1, Number(count) || 20));
  if (!shuffle) {
    return allQuestions.slice(0, target);
  }

  const meta = EXAM_CATALOG[examType] || EXAM_CATALOG.ehliyet;
  const weights = meta.weights || [];

  const picked = [];
  const pickedIds = new Set();

  for (const [cat, ratio] of weights) {
    const quota = Math.round(target * ratio);
    if (quota <= 0) continue;
    const catPool = shuffleArray(allQuestions.filter((q) => q.category === cat));
    for (const q of catPool.slice(0, quota)) {
      if (picked.length < target && !pickedIds.has(q.id)) {
        picked.push(q);
        pickedIds.add(q.id);
      }
    }
  }

  // Fill any shortfall (or rounding remainder) randomly from remaining unused questions
  if (picked.length < target) {
    const rest = shuffleArray(allQuestions.filter((q) => !pickedIds.has(q.id)));
    for (const q of rest) {
      if (picked.length >= target) break;
      picked.push(q);
      pickedIds.add(q.id);
    }
  }

  return shuffleArray(picked).slice(0, target);
}

const server = http.createServer(async (req, res) => {
  const urlObj = new URL(req.url, `http://${req.headers.host || 'localhost'}`);
  const pathname = urlObj.pathname;
  const method = req.method;

  try {
    // Static UI routes
    if (method === 'GET' && (pathname === '/' || pathname === '/student' || pathname === '/client')) {
      return serveFile(res, STUDENT_HTML, 'text/html; charset=utf-8');
    }
    if (method === 'GET' && (pathname === '/admin' || pathname === '/yonetici')) {
      if (!isAdminClientAllowed(req)) {
        res.writeHead(302, { Location: '/' });
        res.end();
        return;
      }
      return serveFile(res, ADMIN_HTML, 'text/html; charset=utf-8');
    }
    if (method === 'GET' && pathname === '/shared/styles.css') {
      return serveFile(res, SHARED_CSS, 'text/css; charset=utf-8');
    }

    // Admin login (server PC only unless ALLOW_REMOTE_ADMIN=true)
    if (method === 'POST' && pathname === '/api/admin/login') {
      if (!isAdminClientAllowed(req)) {
        return sendJson(res, 403, { error: 'Yönetici paneline yalnızca sunucu bilgisayarından erişilebilir.' });
      }
      const body = await readJsonBody(req);
      if (String(body.pin || '').trim() !== String(ADMIN_PIN)) {
        return sendJson(res, 401, { error: 'Hatalı yönetici PIN kodu.' });
      }
      const token = crypto.randomBytes(24).toString('hex');
      adminTokens.add(token);
      return sendJson(res, 200, { token, state: getAdminSnapshot() });
    }

    if (method === 'POST' && pathname === '/api/admin/logout') {
      const token = req.headers['x-admin-token'] || urlObj.searchParams.get('token');
      if (token) adminTokens.delete(token);
      return sendJson(res, 200, { ok: true });
    }

    // Admin SSE stream
    if (method === 'GET' && pathname === '/api/admin/stream') {
      if (!isAdminClientAllowed(req)) {
        return sendJson(res, 403, { error: 'Yönetici paneline yalnızca sunucu bilgisayarından erişilebilir.' });
      }
      if (!isAdminAuthorized(req, urlObj)) {
        return sendJson(res, 401, { error: 'Yetkisiz erişim' });
      }
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no'
      });
      adminClients.add(res);
      sendSSE(res, 'state', getAdminSnapshot());
      const hb = setInterval(() => res.write(': ping\n\n'), 20000);
      req.on('close', () => {
        clearInterval(hb);
        adminClients.delete(res);
      });
      return;
    }

    // Protected Admin API routes
    if (pathname.startsWith('/api/admin/')) {
      if (!isAdminClientAllowed(req)) {
        return sendJson(res, 403, { error: 'Yönetici paneline yalnızca sunucu bilgisayarından erişilebilir.' });
      }
      if (!isAdminAuthorized(req, urlObj)) {
        return sendJson(res, 401, { error: 'Yetkisiz erişim' });
      }

      if (method === 'GET' && pathname === '/api/admin/state') {
        return sendJson(res, 200, getAdminSnapshot());
      }

      if (method === 'POST' && pathname === '/api/admin/config') {
        const body = await readJsonBody(req);
        if (typeof body.examType === 'string' && EXAM_CATALOG[body.examType]) {
          const nextType = body.examType;
          if (nextType !== examState.config.examType) {
            if (examState.status === 'running' || examState.status === 'paused') {
              return sendJson(res, 400, {
                error: 'Sınav devam ederken ders değiştirilemez. Önce sınavı bitirin veya sıfırlayın.'
              });
            }
            const meta = EXAM_CATALOG[nextType];
            examState.config.examType = nextType;
            examState.config.examTypeName = meta.name;
            questions = questionBanks[nextType] || [];
            if (typeof body.examTitle !== 'string' || !body.examTitle.trim()) {
              examState.config.examTitle = meta.defaultTitle;
            }
            if (body.passScore === undefined) {
              examState.config.passScore = meta.passScore;
            }
            if (body.durationMinutes === undefined) {
              examState.config.durationMinutes = meta.durationMinutes;
              if (examState.status === 'waiting') {
                examState.remainingSeconds = meta.durationMinutes * 60;
              }
            }
            const maxQ = Math.max(1, questions.length);
            examState.config.questionCount = Math.min(maxQ, Math.max(1, examState.config.questionCount || 20));
          }
        }
        if (typeof body.examTitle === 'string' && body.examTitle.trim()) {
          examState.config.examTitle = body.examTitle.trim().slice(0, 120);
        }
        if (typeof body.salonName === 'string' && body.salonName.trim()) {
          examState.config.salonName = body.salonName.trim().slice(0, 80);
        }
        if (body.durationMinutes !== undefined) {
          const dur = Math.max(1, Math.min(180, Number(body.durationMinutes) || 45));
          examState.config.durationMinutes = dur;
          if (examState.status === 'waiting') {
            examState.remainingSeconds = dur * 60;
          }
        }
        if (body.passScore !== undefined) {
          examState.config.passScore = Math.max(1, Math.min(100, Number(body.passScore) || 70));
        }
        if (body.questionCount !== undefined) {
          const maxQ = Math.max(1, questions.length);
          examState.config.questionCount = Math.max(1, Math.min(maxQ, Number(body.questionCount) || maxQ));
        }
        if (body.shuffleQuestions !== undefined) {
          examState.config.shuffleQuestions = Boolean(body.shuffleQuestions);
        }
        if (body.showReviewAfterExam !== undefined) {
          examState.config.showReviewAfterExam = Boolean(body.showReviewAfterExam);
        }
        if (body.allowLateJoin !== undefined) {
          examState.config.allowLateJoin = Boolean(body.allowLateJoin);
        }

        broadcastAllStudents('config_updated', { config: examState.config, remainingSeconds: getRemainingSeconds() });
        broadcastAdmin('state');
        return sendJson(res, 200, getAdminSnapshot());
      }

      if (method === 'POST' && pathname === '/api/admin/exam/start') {
        if (questions.length === 0) {
          return sendJson(res, 400, { error: 'Seçili dersin soru bankası boş! Önce soru ekleyin.' });
        }

        if (examState.status === 'finished') {
          examState.sessionId = crypto.randomUUID();
        }
        clearFinishedLocks();

        const count = Math.min(questions.length, Math.max(1, Number(examState.config.questionCount) || 20));
        examState.activeQuestions = selectExamQuestions(
          questions,
          count,
          examState.config.shuffleQuestions,
          examState.config.examType
        );
        examState.status = 'running';
        examState.startedAt = Date.now();
        examState.remainingSeconds = examState.config.durationMinutes * 60;
        examState.endsAt = Date.now() + examState.remainingSeconds * 1000;

        for (const student of examState.students.values()) {
          student.status = 'in_exam';
          student.answers = {};
          student.flagged = [];
          student.currentQuestion = 0;
          student.finishedAt = null;
          student.score = null;
          student.correctCount = null;
          student.wrongCount = null;
          student.blankCount = null;
          student.passed = null;
          student.categoryBreakdown = [];
          student.review = [];
        }

        // Push questions to all connected student computers immediately!
        broadcastAllStudents('exam_started', (student) => (student ? buildStudentSyncPayload(student) : {}));
        broadcastAdmin('state');
        return sendJson(res, 200, getAdminSnapshot());
      }

      if (method === 'POST' && pathname === '/api/admin/exam/pause') {
        if (examState.status === 'running') {
          examState.remainingSeconds = getRemainingSeconds();
          examState.endsAt = null;
          examState.status = 'paused';
          broadcastAllStudents('exam_paused', { examStatus: 'paused', remainingSeconds: examState.remainingSeconds });
        } else if (examState.status === 'paused') {
          examState.status = 'running';
          examState.endsAt = Date.now() + examState.remainingSeconds * 1000;
          broadcastAllStudents('exam_resumed', { examStatus: 'running', remainingSeconds: examState.remainingSeconds });
        }
        broadcastAdmin('state');
        return sendJson(res, 200, getAdminSnapshot());
      }

      if (method === 'POST' && pathname === '/api/admin/exam/finish') {
        finishExamForAll();
        return sendJson(res, 200, getAdminSnapshot());
      }

      if (method === 'POST' && pathname === '/api/admin/exam/reset') {
        const body = await readJsonBody(req);
        examState.sessionId = crypto.randomUUID();
        examState.status = 'waiting';
        examState.startedAt = null;
        examState.endsAt = null;
        examState.remainingSeconds = examState.config.durationMinutes * 60;
        examState.activeQuestions = [];
        clearFinishedLocks();

        if (body.clearStudents) {
          for (const studentId of examState.students.keys()) {
            broadcastStudent(studentId, 'kicked', { reason: 'Salon sıfırlandı. Lütfen tekrar giriş yapın.' });
          }
          examState.students.clear();
        } else {
          for (const student of examState.students.values()) {
            student.status = 'waiting';
            student.ready = false;
            student.answers = {};
            student.flagged = [];
            student.currentQuestion = 0;
            student.finishedAt = null;
            student.score = null;
            student.correctCount = null;
            student.wrongCount = null;
            student.blankCount = null;
            student.passed = null;
            student.categoryBreakdown = [];
            student.review = [];
          }
          broadcastAllStudents('exam_reset', (student) => (student ? buildStudentSyncPayload(student) : {}));
        }

        broadcastAdmin('state');
        return sendJson(res, 200, getAdminSnapshot());
      }

      // Single student actions
      const studentActionMatch = pathname.match(/^\/api\/admin\/students\/([^/]+)\/(finish|kick|unlock|seat)$/);
      if (method === 'POST' && studentActionMatch) {
        const studentId = decodeURIComponent(studentActionMatch[1]);
        const action = studentActionMatch[2];
        const student = examState.students.get(studentId);
        if (!student) {
          return sendJson(res, 404, { error: 'Öğrenci bulunamadı' });
        }
        if (action === 'seat') {
          const body = await readJsonBody(req);
          const rawNewSeat = String(body.seatNo || '').trim().slice(0, 40);
          if (!rawNewSeat) {
            return sendJson(res, 400, { error: 'Geçerli bir masa / PC adı giriniz (ör. PC14).' });
          }
          const finalSeat = rawNewSeat;
          student.seatNo = finalSeat;
          student.pcUsername = finalSeat;
          rememberIpSeat(student.ip, finalSeat);
          if (student.status === 'finished') {
            lockFinishedStudent(student);
          }
          broadcastStudent(student.id, 'identity_updated', buildStudentSyncPayload(student));
        } else if (action === 'finish' && student.status === 'in_exam') {
          gradeStudent(student);
          broadcastStudent(student.id, 'exam_finished', buildStudentSyncPayload(student));
        } else if (action === 'unlock' && student.status === 'finished') {
          unlockFinishedStudent(student);
          student.unlockedByAdmin = true;
          student.status = (examState.status === 'running' || examState.status === 'paused') ? 'in_exam' : 'waiting';
          student.finishedAt = null;
          student.score = null;
          student.correctCount = null;
          student.wrongCount = null;
          student.blankCount = null;
          student.passed = null;
          student.categoryBreakdown = [];
          student.review = [];
          broadcastStudent(student.id, student.status === 'in_exam' ? 'exam_started' : 'exam_reset', buildStudentSyncPayload(student));
        } else if (action === 'kick') {
          unlockFinishedStudent(student);
          broadcastStudent(student.id, 'kicked', { reason: 'Sınav yöneticisi tarafından oturumunuz sonlandırıldı.' });
          examState.students.delete(studentId);
        }
        broadcastAdmin('state');
        return sendJson(res, 200, getAdminSnapshot());
      }

      // Question Bank CRUD (operates on the currently selected examType bank)
      if (method === 'POST' && pathname === '/api/admin/questions') {
        const body = await readJsonBody(req);
        if (!body.text || !Array.isArray(body.options) || body.options.length !== 4) {
          return sendJson(res, 400, { error: 'Soru metni ve 4 şık zorunludur.' });
        }
        const defaultCat = getActiveExamMeta().categories[0] || 'Genel';
        const newQ = {
          id: 'q_' + Date.now() + '_' + crypto.randomBytes(2).toString('hex'),
          category: String(body.category || defaultCat).trim(),
          text: String(body.text).trim(),
          svg: typeof body.svg === 'string' ? body.svg.trim() : '',
          imageUrl: typeof body.imageUrl === 'string' ? body.imageUrl.trim() : '',
          options: body.options.map((o) => String(o).trim()),
          correctIndex: Math.max(0, Math.min(3, Number(body.correctIndex) || 0)),
          explanation: String(body.explanation || '').trim()
        };
        questions.push(newQ);
        questionBanks[examState.config.examType] = questions;
        saveQuestionsForType(examState.config.examType, questions);
        broadcastAdmin('state');
        return sendJson(res, 201, { question: newQ, state: getAdminSnapshot() });
      }

      const qMatch = pathname.match(/^\/api\/admin\/questions\/([^/]+)$/);
      if (qMatch && method === 'PUT') {
        const qId = decodeURIComponent(qMatch[1]);
        const idx = questions.findIndex((q) => q.id === qId);
        if (idx === -1) return sendJson(res, 404, { error: 'Soru bulunamadı' });
        const body = await readJsonBody(req);
        questions[idx] = {
          ...questions[idx],
          category: String(body.category || questions[idx].category).trim(),
          text: String(body.text || questions[idx].text).trim(),
          svg: body.svg !== undefined ? String(body.svg).trim() : (questions[idx].svg || ''),
          imageUrl: body.imageUrl !== undefined ? String(body.imageUrl).trim() : (questions[idx].imageUrl || ''),
          options: Array.isArray(body.options) && body.options.length === 4
            ? body.options.map((o) => String(o).trim())
            : questions[idx].options,
          correctIndex: body.correctIndex !== undefined
            ? Math.max(0, Math.min(3, Number(body.correctIndex)))
            : questions[idx].correctIndex,
          explanation: body.explanation !== undefined ? String(body.explanation).trim() : (questions[idx].explanation || '')
        };
        questionBanks[examState.config.examType] = questions;
        saveQuestionsForType(examState.config.examType, questions);
        broadcastAdmin('state');
        return sendJson(res, 200, { question: questions[idx], state: getAdminSnapshot() });
      }

      if (qMatch && method === 'DELETE') {
        const qId = decodeURIComponent(qMatch[1]);
        const prevLen = questions.length;
        questions = questions.filter((q) => q.id !== qId);
        if (questions.length === prevLen) return sendJson(res, 404, { error: 'Soru bulunamadı' });
        questionBanks[examState.config.examType] = questions;
        saveQuestionsForType(examState.config.examType, questions);
        if (examState.config.questionCount > questions.length && questions.length > 0) {
          examState.config.questionCount = questions.length;
        }
        broadcastAdmin('state');
        return sendJson(res, 200, getAdminSnapshot());
      }

      if (method === 'POST' && pathname === '/api/admin/questions/import') {
        const body = await readJsonBody(req);
        const list = Array.isArray(body.questions) ? body.questions : (Array.isArray(body) ? body : null);
        if (!list || list.length === 0) {
          return sendJson(res, 400, { error: 'Geçerli soru listesi (JSON array) gönderilmelidir.' });
        }
        const defaultCat = getActiveExamMeta().categories[0] || 'Genel';
        const normalized = list
          .filter((q) => q && q.text && Array.isArray(q.options) && q.options.length === 4)
          .map((q, i) => ({
            id: q.id || `imp_${Date.now()}_${i}`,
            category: String(q.category || defaultCat).trim(),
            text: String(q.text).trim(),
            svg: typeof q.svg === 'string' ? q.svg.trim() : '',
            imageUrl: typeof q.imageUrl === 'string' ? q.imageUrl.trim() : '',
            options: q.options.map((o) => String(o).trim()),
            correctIndex: Math.max(0, Math.min(3, Number(q.correctIndex) || 0)),
            explanation: String(q.explanation || '').trim()
          }));
        if (normalized.length === 0) {
          return sendJson(res, 400, { error: 'İçe aktarılabilir geçerli soru bulunamadı.' });
        }
        if (body.replace) {
          questions = normalized;
        } else {
          questions = [...questions, ...normalized];
        }
        questionBanks[examState.config.examType] = questions;
        saveQuestionsForType(examState.config.examType, questions);
        examState.config.questionCount = Math.min(questions.length, Math.max(1, examState.config.questionCount));
        broadcastAdmin('state');
        return sendJson(res, 200, { imported: normalized.length, state: getAdminSnapshot() });
      }

      // Admin Roster (PC Kullanıcı Adı <-> Aday Eşleştirme) CRUD
      if (method === 'GET' && pathname === '/api/admin/roster') {
        return sendJson(res, 200, { roster });
      }

      if (method === 'POST' && pathname === '/api/admin/roster') {
        const body = await readJsonBody(req);
        const pcUsername = String(body.pcUsername || '').trim().slice(0, 40);
        const fullName = String(body.fullName || '').trim().slice(0, 80);
        const tcNo = String(body.tcNo || '').replace(/\D/g, '').slice(0, 11) || generateFallbackTc(pcUsername);
        if (!pcUsername || !fullName) {
          return sendJson(res, 400, { error: 'Bilgisayar kullanıcı adı (Masa No) ve Ad Soyad zorunludur.' });
        }
        const normKey = normalizeSeat(pcUsername);
        const idx = roster.findIndex((r) => normalizeSeat(r.pcUsername) === normKey);
        const entry = { pcUsername, tcNo, fullName };
        if (idx >= 0) {
          roster[idx] = entry;
        } else {
          roster.push(entry);
        }
        saveRoster(roster);
        syncConnectedStudentsWithRoster();
        broadcastAdmin('state');
        return sendJson(res, 200, { entry, roster, state: getAdminSnapshot() });
      }

      if (method === 'POST' && pathname === '/api/admin/roster/bulk') {
        const body = await readJsonBody(req);
        let parsedEntries = [];
        if (Array.isArray(body.items)) {
          parsedEntries = body.items
            .map((it) => ({
              pcUsername: String((it && it.pcUsername) || '').trim().slice(0, 40),
              fullName: String((it && it.fullName) || '').trim().slice(0, 80),
              tcNo: String((it && it.tcNo) || '').replace(/\D/g, '').slice(0, 11)
            }))
            .filter((e) => e.pcUsername && e.fullName);
        } else if (typeof body.text === 'string') {
          const lines = body.text.split(/\r?\n/);
          for (const rawLine of lines) {
            const line = rawLine.trim();
            if (!line || line.startsWith('#')) continue;
            const parts = line.split(/[;,\t]+/).map((p) => p.trim()).filter(Boolean);
            if (parts.length < 2) continue;
            const pcUsername = parts[0].slice(0, 40);
            let fullName = '';
            let tcNo = '';
            if (parts.length === 2) {
              fullName = parts[1].slice(0, 80);
              tcNo = generateFallbackTc(pcUsername);
            } else {
              // Support both "PC;Ad Soyad;TC" and "PC;TC;Ad Soyad"
              const p1Digits = parts[1].replace(/\D/g, '');
              const p2Digits = parts[2].replace(/\D/g, '');
              if (p1Digits.length >= 6 && p1Digits.length === parts[1].replace(/\s/g, '').length) {
                tcNo = p1Digits.slice(0, 11);
                fullName = parts[2].slice(0, 80);
              } else {
                fullName = parts[1].slice(0, 80);
                tcNo = (p2Digits || generateFallbackTc(pcUsername)).slice(0, 11);
              }
            }
            if (pcUsername && fullName) {
              parsedEntries.push({ pcUsername, tcNo: tcNo || generateFallbackTc(pcUsername), fullName });
            }
          }
        }
        if (parsedEntries.length === 0) {
          return sendJson(res, 400, { error: 'Geçerli aday satırı bulunamadı. Örnek biçim: PC01;Ahmet Yılmaz;12345678902' });
        }
        if (body.replace) {
          roster = [];
        }
        for (const item of parsedEntries) {
          const normKey = normalizeSeat(item.pcUsername);
          const idx = roster.findIndex((r) => normalizeSeat(r.pcUsername) === normKey);
          const cleanItem = {
            pcUsername: item.pcUsername,
            tcNo: item.tcNo || generateFallbackTc(item.pcUsername),
            fullName: item.fullName
          };
          if (idx >= 0) {
            roster[idx] = cleanItem;
          } else {
            roster.push(cleanItem);
          }
        }
        saveRoster(roster);
        syncConnectedStudentsWithRoster();
        broadcastAdmin('state');
        return sendJson(res, 200, { imported: parsedEntries.length, roster, state: getAdminSnapshot() });
      }

      const rosterMatch = pathname.match(/^\/api\/admin\/roster\/([^/]+)$/);
      if (rosterMatch && method === 'DELETE') {
        const key = normalizeSeat(decodeURIComponent(rosterMatch[1]));
        const prevLen = roster.length;
        roster = roster.filter((r) => normalizeSeat(r.pcUsername) !== key);
        if (roster.length === prevLen) {
          return sendJson(res, 404, { error: 'Kayıt bulunamadı.' });
        }
        saveRoster(roster);
        syncConnectedStudentsWithRoster();
        broadcastAdmin('state');
        return sendJson(res, 200, { roster, state: getAdminSnapshot() });
      }
    }

    // Public API & Launcher downloads
    if (method === 'GET' && pathname === '/api/public/info') {
      return sendJson(res, 200, {
        sessionId: examState.sessionId,
        examStatus: examState.status,
        config: examState.config,
        remainingSeconds: getRemainingSeconds()
      });
    }

    if (method === 'GET' && pathname === '/api/public/launcher.bat') {
      const baseUrl = resolvePublicBaseUrl(req, urlObj);
      const bat = [
        '@echo off',
        'chcp 65001 >nul',
        'REM T.C. MEB MTSK (Ehliyet) e-Sinav — Ogrenci Bilgisayari Otomatik Baslatici',
        'REM Client bilgisayarin Windows kullanici adini (%USERNAME%) ve bilgisayar adini (%COMPUTERNAME%) otomatik gonderir.',
        `set SERVER_URL=${baseUrl}`,
        'powershell -NoProfile -Command "$u=[uri]::EscapeDataString($env:USERNAME); $h=[uri]::EscapeDataString($env:COMPUTERNAME); Start-Process (\'%SERVER_URL%/?pc=\' + $u + \'&host=\' + $h)" || start "" "%SERVER_URL%/?pc=%USERNAME%&host=%COMPUTERNAME%"',
        ''
      ].join('\r\n');
      res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': 'attachment; filename="client-baslat.bat"',
        'Cache-Control': 'no-store'
      });
      res.end(bat);
      return;
    }

    if (method === 'GET' && pathname === '/api/public/launcher.sh') {
      const baseUrl = resolvePublicBaseUrl(req, urlObj);
      const sh = [
        '#!/usr/bin/env bash',
        '# T.C. MEB MTSK (Ehliyet) e-Sınav — Öğrenci Bilgisayarı Otomatik Başlatıcı (Linux / macOS)',
        `SERVER_URL="\${1:-${baseUrl}}"`,
        'PC_USER="$(whoami)"',
        'PC_HOST="$(hostname -s 2>/dev/null || hostname)"',
        'ENC_USER="$(python3 -c \'import sys,urllib.parse; print(urllib.parse.quote(sys.argv[1]))\' "$PC_USER" 2>/dev/null || echo "$PC_USER")"',
        'ENC_HOST="$(python3 -c \'import sys,urllib.parse; print(urllib.parse.quote(sys.argv[1]))\' "$PC_HOST" 2>/dev/null || echo "$PC_HOST")"',
        'TARGET="${SERVER_URL}/?pc=${ENC_USER}&host=${ENC_HOST}"',
        'if command -v xdg-open >/dev/null 2>&1; then',
        '  xdg-open "$TARGET" >/dev/null 2>&1 &',
        'elif command -v open >/dev/null 2>&1; then',
        '  open "$TARGET"',
        'else',
        '  echo "Tarayıcıda açın: $TARGET"',
        'fi',
        ''
      ].join('\n');
      res.writeHead(200, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Content-Disposition': 'attachment; filename="client-baslat.sh"',
        'Cache-Control': 'no-store'
      });
      res.end(sh);
      return;
    }

    if (method === 'GET' && pathname === '/api/student/session') {
      const cookies = parseCookies(req);
      const clientCookieId = cookies.meb_client_id || '';
      const qStudentId = urlObj.searchParams.get('studentId') || '';
      const qPc = String(urlObj.searchParams.get('pc') || '').trim().slice(0, 40);
      const qHost = String(urlObj.searchParams.get('host') || '').trim().slice(0, 40);
      const ip = getClientIp(req);

      const resolved = await resolveClientSeatIdentity(qPc, qHost, ip, clientCookieId);
      const effectiveSeat = resolved.seatNo;
      const matchedForLock = resolved.matchedEntry;

      // 1. Check if this browser/device/PC already finished this session
      const lockedFinished = findFinishedStudentForRequest(
        req,
        matchedForLock ? matchedForLock.tcNo : '',
        effectiveSeat,
        qStudentId,
        resolved.hostName || qHost
      );
      if (lockedFinished) {
        const lockHeaders = buildFinishCookieHeaders(lockedFinished.lockedWithoutRecord ? null : lockedFinished, req);
        return sendJson(res, 200, {
          sessionId: examState.sessionId,
          active: true,
          locked: true,
          lockReason: 'Bu sınav oturumunu tamamladınız. Yeni sekme açarak tekrar sınava giremezsiniz.',
          payload: lockedFinished.lockedWithoutRecord ? null : buildStudentSyncPayload(lockedFinished)
        }, lockHeaders);
      }

      // 2. Check existing active session by studentId, browser cookie, LAN IP, or explicit same-host seatNo
      let found = qStudentId ? examState.students.get(qStudentId) : null;
      if (found && !isLoopbackIp(ip) && found.ip !== ip && found.clientCookieId !== clientCookieId) {
        found = null;
      }
      if (!found && clientCookieId) {
        for (const s of examState.students.values()) {
          if (s.clientCookieId === clientCookieId) {
            found = s;
            break;
          }
        }
      }
      if (!found && !isLoopbackIp(ip)) {
        for (const s of examState.students.values()) {
          if (s.ip === ip) {
            found = s;
            break;
          }
        }
      }
      if (!found && effectiveSeat && isLoopbackIp(ip) && ((qPc && !isGenericPcUsername(qPc)) || (qHost && !isGenericPcUsername(qHost)))) {
        const normSeat = normalizeSeat(effectiveSeat);
        for (const s of examState.students.values()) {
          if (normalizeSeat(s.seatNo) === normSeat) {
            found = s;
            break;
          }
        }
      }

      if (found) {
        const extraHeaders = found.status === 'finished'
          ? buildFinishCookieHeaders(found, req)
          : (found.unlockedByAdmin
            ? { 'Set-Cookie': 'meb_finished_session=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0' }
            : {});
        return sendJson(res, 200, {
          sessionId: examState.sessionId,
          active: true,
          locked: found.status === 'finished',
          lockReason: found.status === 'finished'
            ? 'Bu sınav oturumunu tamamladınız. Yeni sekme açarak tekrar sınava giremezsiniz.'
            : '',
          payload: buildStudentSyncPayload(found)
        }, extraHeaders);
      }

      return sendJson(res, 200, {
        sessionId: examState.sessionId,
        active: false,
        locked: false,
        examStatus: examState.status,
        allowLateJoin: Boolean(examState.config.allowLateJoin),
        detectedSeat: effectiveSeat,
        config: examState.config
      });
    }

    if (method === 'POST' && pathname === '/api/student/auto-join') {
      const body = await readJsonBody(req);
      const rawPc = String(body.pcUsername || '').trim().slice(0, 40);
      const rawHost = String(body.hostName || '').trim().slice(0, 40);
      const bodyStudentId = String(body.studentId || '').trim().slice(0, 64);
      const cookies = parseCookies(req);
      const clientCookieId = cookies.meb_client_id || ('cli_' + crypto.randomBytes(12).toString('hex'));
      const ip = getClientIp(req);
      const cookieHeader = {
        'Set-Cookie': `meb_client_id=${encodeURIComponent(clientCookieId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`
      };

      // Check existing student by cookie first so reloads without ?pc keep the same seat
      let existingByCookie = null;
      if (cookies.meb_client_id) {
        for (const s of examState.students.values()) {
          if (s.clientCookieId === cookies.meb_client_id) {
            existingByCookie = s;
            break;
          }
        }
      }

      // Resolve this client PC's real username / computer name (avoids generic "admin" collisions & sequential numbering)
      const resolved = await resolveClientSeatIdentity(rawPc, rawHost, ip, clientCookieId);
      let seatNo = resolved.seatNo;
      const hostName = resolved.hostName || rawHost;
      const matchedEntry = resolved.matchedEntry;
      if (!rawPc && !rawHost && existingByCookie && existingByCookie.seatNo && !isGenericPcUsername(existingByCookie.seatNo)) {
        seatNo = existingByCookie.seatNo;
      }
      const candidateTc = matchedEntry ? matchedEntry.tcNo : '';

      // 1. Strictly block re-entry if this PC / cookie / TC / IP / finished-session already finished this session
      const lockedFinished = findFinishedStudentForRequest(req, candidateTc, seatNo, bodyStudentId, hostName);
      if (lockedFinished) {
        const lockHeaders = buildFinishCookieHeaders(lockedFinished.lockedWithoutRecord ? null : lockedFinished, req);
        return sendJson(res, 403, {
          error: 'Bu oturumda sınav zaten tamamlandı. Yeni sekme açarak tekrar sınava giremezsiniz.',
          alreadyFinished: true,
          payload: lockedFinished.lockedWithoutRecord ? null : buildStudentSyncPayload(lockedFinished)
        }, lockHeaders);
      }

      // 2. Reuse existing active student (by cookie, LAN IP, or explicit same-machine seatNo — NEVER hijack another LAN IP!)
      let existing = existingByCookie;
      if (!existing && !isLoopbackIp(ip)) {
        for (const s of examState.students.values()) {
          if (s.ip === ip) {
            existing = s;
            break;
          }
        }
      }
      if (!existing && isLoopbackIp(ip) && ((rawPc && !isGenericPcUsername(rawPc)) || (rawHost && !isGenericPcUsername(rawHost)))) {
        const normSeat = normalizeSeat(seatNo);
        for (const s of examState.students.values()) {
          if (normalizeSeat(s.seatNo) === normSeat) {
            existing = s;
            break;
          }
        }
      }

      if (existing) {
        if (existing.status === 'finished') {
          return sendJson(res, 403, {
            error: 'Bu oturumda sınav zaten tamamlandı. Tekrar giriş yapılamaz.',
            alreadyFinished: true,
            payload: buildStudentSyncPayload(existing)
          }, cookieHeader);
        }
        if ((rawPc || rawHost) && seatNo && normalizeSeat(existing.seatNo) !== normalizeSeat(seatNo)) {
          existing.seatNo = seatNo;
          existing.pcUsername = seatNo;
          if (!existing.rosterMatched) existing.fullName = seatNo;
        }
        if (hostName) existing.hostName = hostName;
        const liveRoster = findRosterEntry(existing.pcUsername || existing.seatNo, existing.hostName || hostName, ip);
        if (liveRoster) {
          existing.seatNo = liveRoster.pcUsername;
          existing.pcUsername = liveRoster.pcUsername;
          existing.fullName = liveRoster.fullName;
          existing.tcNo = liveRoster.tcNo;
          existing.rosterMatched = true;
        }
        if (existing.status === 'unassigned') {
          const canEnterExam = (examState.status === 'running' || examState.status === 'paused') && examState.config.allowLateJoin;
          existing.status = canEnterExam ? 'in_exam' : 'waiting';
        }
        existing.connected = true;
        existing.ip = ip;
        existing.clientCookieId = clientCookieId;
        broadcastAdmin('state');
        return sendJson(res, 200, buildStudentSyncPayload(existing), cookieHeader);
      }

      // 3. Enforce exam status & late join settings
      if (examState.status === 'finished') {
        return sendJson(res, 403, {
          error: 'Bu sınav oturumu sona erdi. Yönetici yeni oturum başlatana kadar giriş yapılamaz.'
        }, cookieHeader);
      }
      if ((examState.status === 'running' || examState.status === 'paused') && !examState.config.allowLateJoin) {
        return sendJson(res, 403, {
          error: 'Sınav başladıktan sonra yeni aday girişi kapalıdır. Teknik sorun varsa Salon Başkanına başvurun.'
        }, cookieHeader);
      }

      // Disambiguate if another distinct LAN PC already holds the exact same seatNo (e.g. two PCs both named "admin")
      if (!isLoopbackIp(ip)) {
        const seatInUseByOtherIp = Array.from(examState.students.values()).some(
          (s) => normalizeSeat(s.seatNo) === normalizeSeat(seatNo) && s.ip !== ip
        );
        if (seatInUseByOtherIp) {
          const lastOctet = ip.includes('.') ? ip.split('.').pop() : ip.slice(-4);
          seatNo = `${seatNo}-${lastOctet}`;
        }
      }

      // 4. Auto-join directly with PC username / seat number (no fake names or fake TC numbers)
      const isMatched = Boolean(matchedEntry && !examState.finishedLocks.tcNos.has(matchedEntry.tcNo));
      const fullName = isMatched ? matchedEntry.fullName : seatNo;
      const tcNo = isMatched ? matchedEntry.tcNo : '';
      const initialStatus = (examState.status === 'running' || examState.status === 'paused') ? 'in_exam' : 'waiting';

      const id = 'stu_' + crypto.randomBytes(6).toString('hex');
      const student = {
        id,
        tcNo,
        fullName,
        seatNo,
        pcUsername: seatNo,
        hostName,
        rosterMatched: isMatched,
        ready: false,
        ip,
        clientCookieId,
        status: initialStatus,
        connected: true,
        joinedAt: Date.now(),
        finishedAt: null,
        answers: {},
        flagged: [],
        currentQuestion: 0,
        score: null,
        correctCount: null,
        wrongCount: null,
        blankCount: null,
        passed: null,
        categoryBreakdown: [],
        review: []
      };
      examState.students.set(id, student);

      broadcastAdmin('state');
      return sendJson(res, 200, buildStudentSyncPayload(student), cookieHeader);
    }

    if (method === 'POST' && pathname === '/api/student/confirm-ready') {
      const body = await readJsonBody(req);
      const student = examState.students.get(body.studentId);
      if (!student) return sendJson(res, 404, { error: 'Öğrenci oturumu bulunamadı.' });
      student.ready = true;
      broadcastAdmin('state');
      return sendJson(res, 200, { ok: true, student: buildStudentSyncPayload(student).student });
    }

    if (method === 'POST' && pathname === '/api/student/join') {
      const body = await readJsonBody(req);
      const schoolNo = String(body.schoolNo || body.tcNo || '').trim().replace(/\s+/g, '').slice(0, 20);
      const fullName = String(body.fullName || '').trim().replace(/\s+/g, ' ').slice(0, 80);
      const rawPc = String(body.pcUsername || body.seatNo || '').trim().slice(0, 40);
      const rawHost = String(body.hostName || '').trim().slice(0, 40);
      const bodyStudentId = String(body.studentId || '').trim().slice(0, 64);

      if (!schoolNo || schoolNo.length < 1) {
        return sendJson(res, 400, { error: 'Lütfen geçerli bir Okul Numarası giriniz.' });
      }
      if (!fullName || fullName.length < 3) {
        return sendJson(res, 400, { error: 'Lütfen Adınızı ve Soyadınızı eksiksiz giriniz.' });
      }

      const cookies = parseCookies(req);
      const clientCookieId = cookies.meb_client_id || ('cli_' + crypto.randomBytes(12).toString('hex'));
      const ip = getClientIp(req);
      const cookieHeader = {
        'Set-Cookie': `meb_client_id=${encodeURIComponent(clientCookieId)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=86400`
      };

      const resolved = await resolveClientSeatIdentity(rawPc, rawHost, ip, clientCookieId);
      let seatNo = resolved.seatNo;
      const hostName = resolved.hostName || rawHost;

      // 1. Block re-entry if this schoolNo, seat, browser cookie, finished-session cookie, or LAN PC already finished
      const lockedFinished = findFinishedStudentForRequest(req, schoolNo, seatNo, bodyStudentId, hostName);
      if (lockedFinished) {
        const lockHeaders = buildFinishCookieHeaders(lockedFinished.lockedWithoutRecord ? null : lockedFinished, req);
        return sendJson(res, 403, {
          error: 'Bu oturumda sınav zaten tamamlandı. Yeni sekme açarak veya farklı bilgilerle tekrar sınava giremezsiniz.',
          alreadyFinished: true,
          payload: lockedFinished.lockedWithoutRecord ? null : buildStudentSyncPayload(lockedFinished)
        }, lockHeaders);
      }

      // 2. If same browser cookie or same LAN IP already has an active student, reuse it (no duplicate attempt)
      let existingSameClient = null;
      for (const s of examState.students.values()) {
        if (s.clientCookieId === clientCookieId || (!isLoopbackIp(ip) && s.ip === ip)) {
          existingSameClient = s;
          break;
        }
      }
      if (existingSameClient) {
        if (existingSameClient.status === 'finished') {
          const lockHeaders = buildFinishCookieHeaders(existingSameClient, req);
          return sendJson(res, 403, {
            error: 'Bu bilgisayarda sınav zaten tamamlandı. Tekrar sınava giremezsiniz.',
            alreadyFinished: true,
            payload: buildStudentSyncPayload(existingSameClient)
          }, lockHeaders);
        }
        // Allow correcting typo while still in waiting room, unless schoolNo belongs to another active student
        if (existingSameClient.status === 'waiting') {
          const dupOther = Array.from(examState.students.values()).find(
            (s) => s.id !== existingSameClient.id && normalizeSeat(s.schoolNo || s.tcNo) === normalizeSeat(schoolNo)
          );
          if (dupOther) {
            return sendJson(res, 409, { error: `${schoolNo} okul numarası ile başka bir öğrenci zaten oturum açmış.` });
          }
          existingSameClient.schoolNo = schoolNo;
          existingSameClient.tcNo = schoolNo;
          existingSameClient.fullName = fullName;
        }
        existingSameClient.connected = true;
        existingSameClient.ip = ip;
        existingSameClient.clientCookieId = clientCookieId;
        broadcastAdmin('state');
        return sendJson(res, 200, buildStudentSyncPayload(existingSameClient), cookieHeader);
      }

      // 3. Check if same schoolNo already exists in this session
      const normSchool = normalizeSeat(schoolNo);
      let existingBySchool = null;
      for (const s of examState.students.values()) {
        if (normalizeSeat(s.schoolNo || s.tcNo) === normSchool) {
          existingBySchool = s;
          break;
        }
      }
      if (existingBySchool) {
        if (existingBySchool.status === 'finished') {
          const lockHeaders = buildFinishCookieHeaders(existingBySchool, req);
          return sendJson(res, 403, {
            error: 'Bu okul numarası ile sınav zaten tamamlandı. Tekrar giriş yapılamaz.',
            alreadyFinished: true,
            payload: buildStudentSyncPayload(existingBySchool)
          }, lockHeaders);
        }
        return sendJson(res, 409, {
          error: `${schoolNo} okul numarası bu oturumda zaten kullanılıyor. Bilgilerinizi kontrol ediniz.`
        });
      }

      // 4. Enforce exam status & late join settings
      if (examState.status === 'finished') {
        return sendJson(res, 403, {
          error: 'Bu sınav oturumu sona erdi. Yönetici yeni oturum başlatana kadar giriş yapılamaz.'
        }, cookieHeader);
      }
      if ((examState.status === 'running' || examState.status === 'paused') && !examState.config.allowLateJoin) {
        return sendJson(res, 403, {
          error: 'Sınav başladıktan sonra yeni öğrenci girişi kapalıdır. Teknik sorun varsa öğretmeninize başvurun.'
        }, cookieHeader);
      }

      // 5. Disambiguate if another distinct client already holds the exact same seatNo
      const seatOccupied = Array.from(examState.students.values()).some(
        (s) => normalizeSeat(s.seatNo) === normalizeSeat(seatNo)
      );
      if (seatOccupied) {
        if (!isLoopbackIp(ip)) {
          const lastOctet = ip.includes('.') ? ip.split('.').pop() : ip.slice(-4);
          seatNo = `${seatNo}-${lastOctet}`;
        } else {
          seatNo = `${seatNo}-${clientCookieId.replace(/^cli_/, '').slice(0, 4).toUpperCase()}`;
        }
      }

      const id = 'stu_' + crypto.randomBytes(6).toString('hex');
      const initialStatus = examState.status === 'running' || examState.status === 'paused' ? 'in_exam' : 'waiting';
      const student = {
        id,
        schoolNo,
        tcNo: schoolNo,
        fullName,
        seatNo,
        pcUsername: seatNo,
        hostName,
        rosterMatched: false,
        ready: true,
        ip,
        clientCookieId,
        status: initialStatus,
        connected: true,
        joinedAt: Date.now(),
        finishedAt: null,
        answers: {},
        flagged: [],
        currentQuestion: 0,
        score: null,
        correctCount: null,
        wrongCount: null,
        blankCount: null,
        passed: null,
        categoryBreakdown: [],
        review: []
      };
      examState.students.set(id, student);

      broadcastAdmin('state');
      return sendJson(res, 200, buildStudentSyncPayload(student), cookieHeader);
    }

    if (method === 'GET' && pathname === '/api/student/stream') {
      const studentId = urlObj.searchParams.get('studentId');
      const student = studentId && examState.students.get(studentId);
      if (!student) {
        return sendJson(res, 404, { error: 'Öğrenci oturumu bulunamadı.' });
      }
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
        'X-Accel-Buffering': 'no'
      });

      if (!studentStreams.has(studentId)) {
        studentStreams.set(studentId, new Set());
      }
      studentStreams.get(studentId).add(res);
      student.connected = true;
      sendSSE(res, 'connected', buildStudentSyncPayload(student));
      broadcastAdmin('state');

      const hb = setInterval(() => res.write(': ping\n\n'), 20000);
      req.on('close', () => {
        clearInterval(hb);
        const set = studentStreams.get(studentId);
        if (set) {
          set.delete(res);
          if (set.size === 0) {
            studentStreams.delete(studentId);
            if (examState.students.has(studentId)) {
              examState.students.get(studentId).connected = false;
              broadcastAdmin('state');
            }
          }
        }
      });
      return;
    }

    if (method === 'POST' && pathname === '/api/student/answer') {
      const body = await readJsonBody(req);
      const student = examState.students.get(body.studentId);
      if (!student) return sendJson(res, 404, { error: 'Öğrenci oturumu bulunamadı.' });
      if (student.status === 'finished') {
        const lockHeaders = buildFinishCookieHeaders(student, req);
        return sendJson(res, 403, {
          error: 'Sınavı zaten tamamladınız. Cevap değiştirilemez.',
          alreadyFinished: true,
          payload: buildStudentSyncPayload(student)
        }, lockHeaders);
      }
      if (examState.status !== 'running' || student.status !== 'in_exam') {
        return sendJson(res, 400, { error: 'Sınav şu anda cevaplamaya açık değil.' });
      }
      const qIdx = Number(body.questionIndex);
      if (Number.isInteger(qIdx) && qIdx >= 0 && qIdx < examState.activeQuestions.length) {
        if (body.answerIndex === null || body.answerIndex === undefined) {
          delete student.answers[qIdx];
        } else {
          const ans = Number(body.answerIndex);
          if (ans >= 0 && ans <= 3) {
            student.answers[qIdx] = ans;
          }
        }
      }
      if (Array.isArray(body.flagged)) {
        student.flagged = body.flagged.filter((n) => Number.isInteger(n));
      }
      if (Number.isInteger(body.currentQuestion)) {
        student.currentQuestion = body.currentQuestion;
      }
      broadcastAdmin('state');
      return sendJson(res, 200, { ok: true });
    }

    if (method === 'POST' && pathname === '/api/student/finish') {
      const body = await readJsonBody(req);
      const student = examState.students.get(body.studentId);
      if (!student) return sendJson(res, 404, { error: 'Öğrenci oturumu bulunamadı.' });
      if (student.status !== 'finished') {
        gradeStudent(student);
      }
      lockFinishedStudent(student, req);
      const lockHeaders = buildFinishCookieHeaders(student, req);
      const payload = buildStudentSyncPayload(student);
      broadcastStudent(student.id, 'exam_finished', payload);
      broadcastAdmin('state');
      return sendJson(res, 200, payload, lockHeaders);
    }

    res.writeHead(404, { 'Content-Type': 'application/json; charset=utf-8' });
    res.end(JSON.stringify({ error: 'Bulunamadı' }));
  } catch (err) {
    sendJson(res, 500, { error: err.message || 'Sunucu hatası' });
  }
});

server.listen(PORT, HOST, () => {
  console.log('\n=======================================================');
  console.log('  T.C. MEB MTSK (EHLİYET) e-SINAV SİSTEMİ SUNUCUSU');
  console.log('=======================================================');
  console.log(`  Yönetici Paneli (Server): http://localhost:${PORT}/admin`);
  console.log(`  Varsayılan Yönetici PIN : ${ADMIN_PIN}`);
  console.log(`  Öğrenci Ekranı (Local)  : http://localhost:${PORT}/`);
  const lans = getLanUrls();
  if (lans.length > 0) {
    console.log('  Ağdaki Öğrenci Client Adresleri:');
    lans.forEach((u) => console.log(`    -> ${u}/`));
  }
  console.log('=======================================================\n');
});
