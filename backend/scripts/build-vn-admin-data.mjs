// Sinh dữ liệu địa chính cho backend từ bảng chuyển đổi chính thức của Cục Thống kê (mốc sáp nhập 01/07/2025):
//   - src/main/resources/locations/vn-locations.json : địa chỉ CŨ 3 cấp (63 tỉnh) mà khách vẫn nhập, cùng định dạng file cũ
//   - src/main/resources/locations/vn-admin-mapping.json : địa chỉ MỚI 2 cấp (34 tỉnh) + bảng đối chiếu cũ -> mới
//
// Chạy MỘT LẦN bằng tay khi cần làm mới dữ liệu (Node 18+, không cần mạng, không cần thư viện ngoài):
//   cd backend && node scripts/build-vn-admin-data.mjs <BangChuyendoi.xlsx> [convert_legacy_2025.csv]
// Tham số 1 (bắt buộc): file Excel tải từ
//   https://danhmuchanhchinh.nso.gov.vn/TAPTIN/BangChuyendoi%C4%90VHCmoi_cu_final.xlsx
// Tham số 2 (tùy chọn): gợi ý "xã mới mặc định" cho xã cũ bị chia, từ vietnamadminunits (MIT, tác giả Trần Ngọc Minh Hiếu)
//   https://raw.githubusercontent.com/tranngocminhhieu/vietnamadminunits/refs/heads/main/data/processed/convert_legacy_2025_with_location_and_default_ward.csv
//   Bảng chính thức không có cột "mặc định"; gợi ý chỉ dùng để CHỌN SẴN một ứng viên, khách vẫn tự chọn lại được.
//
// Mã giữ nguyên hệ mã Tổng cục Thống kê dạng số (bỏ số 0 đầu), trùng mã file vn-locations.json cũ nên đơn và địa chỉ
// mặc định đã lưu vẫn đọc được. Tên đơn vị cũ ưu tiên giữ theo file cũ để khách không thấy tên đổi chính tả.
import { createHash } from 'node:crypto'
import { existsSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateRawSync } from 'node:zlib'

const SOURCE_URL = 'https://danhmuchanhchinh.nso.gov.vn/TAPTIN/BangChuyendoi%C4%90VHCmoi_cu_final.xlsx'
const HINT_SOURCE = 'tranngocminhhieu/vietnamadminunits (MIT) - convert_legacy_2025_with_location_and_default_ward.csv'
const OUT_DIR = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'main', 'resources', 'locations')
const LEGACY_OUT = join(OUT_DIR, 'vn-locations.json')
const MAPPING_OUT = join(OUT_DIR, 'vn-admin-mapping.json')

const [xlsxPath, hintCsvPath] = process.argv.slice(2)
if (!xlsxPath) {
  console.error('Thiếu đường dẫn file Excel. Xem hướng dẫn ở đầu script.')
  process.exit(1)
}

// ---------- đọc xlsx (zip) không cần thư viện ----------
function unzip(buffer) {
  // tìm End Of Central Directory
  let eocd = buffer.length - 22
  while (eocd >= 0 && buffer.readUInt32LE(eocd) !== 0x06054b50) eocd--
  if (eocd < 0) throw new Error('Không đọc được file zip/xlsx')
  const count = buffer.readUInt16LE(eocd + 10)
  let ptr = buffer.readUInt32LE(eocd + 16)
  const files = new Map()
  for (let i = 0; i < count; i++) {
    const method = buffer.readUInt16LE(ptr + 10)
    const compSize = buffer.readUInt32LE(ptr + 20)
    const nameLen = buffer.readUInt16LE(ptr + 28)
    const extraLen = buffer.readUInt16LE(ptr + 30)
    const commentLen = buffer.readUInt16LE(ptr + 32)
    const localOffset = buffer.readUInt32LE(ptr + 42)
    const name = buffer.toString('utf8', ptr + 46, ptr + 46 + nameLen)
    const localNameLen = buffer.readUInt16LE(localOffset + 26)
    const localExtraLen = buffer.readUInt16LE(localOffset + 28)
    const start = localOffset + 30 + localNameLen + localExtraLen
    const raw = buffer.subarray(start, start + compSize)
    files.set(name, method === 0 ? raw : inflateRawSync(raw))
    ptr += 46 + nameLen + extraLen + commentLen
  }
  return files
}

const decodeXml = (s) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"')
  .replace(/&apos;/g, "'").replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n))).replace(/&amp;/g, '&')

function readWorkbook(buffer) {
  const files = unzip(buffer)
  const text = (name) => files.get(name)?.toString('utf8') ?? ''
  const shared = [...text('xl/sharedStrings.xml').matchAll(/<si>([\s\S]*?)<\/si>/g)]
    .map((m) => decodeXml([...m[1].matchAll(/<t[^>]*>([\s\S]*?)<\/t>/g)].map((t) => t[1]).join('')))
  // sheet theo tên -> file qua workbook.xml.rels
  const rels = new Map([...text('xl/_rels/workbook.xml.rels').matchAll(/<Relationship [^>]*Id="([^"]+)"[^>]*Target="([^"]+)"/g)]
    .map((m) => [m[1], m[2].replace(/^\/?(xl\/)?/, 'xl/')]))
  const sheets = new Map([...text('xl/workbook.xml').matchAll(/<sheet [^>]*name="([^"]+)"[^>]*r:id="([^"]+)"/g)]
    .map((m) => [decodeXml(m[1]).trim(), rels.get(m[2])]))
  const colIdx = (ref) => [...ref.replace(/\d+/g, '')].reduce((a, c) => a * 26 + c.charCodeAt(0) - 64, 0) - 1
  return (sheetName) => {
    const xml = text(sheets.get(sheetName))
    if (!xml) throw new Error(`Không thấy sheet "${sheetName}"; có: ${[...sheets.keys()].join(', ')}`)
    const rows = []
    for (const r of xml.matchAll(/<row [^>]*>([\s\S]*?)<\/row>/g)) {
      const row = []
      for (const c of r[1].matchAll(/<c r="([A-Z]+\d+)"([^>]*?)(?:\/>|>([\s\S]*?)<\/c>)/g)) {
        const v = (c[3] ?? '').match(/<v>([\s\S]*?)<\/v>/)
        let val = v ? v[1] : ''
        if (/t="s"/.test(c[2])) val = shared[Number(val)]
        else if (/t="inlineStr"/.test(c[2])) val = decodeXml(((c[3] ?? '').match(/<t[^>]*>([\s\S]*?)<\/t>/) ?? [])[1] ?? '')
        row[colIdx(c[1])] = val
      }
      rows.push(row)
    }
    return rows
  }
}

// ---------- chuẩn hóa ----------
const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim()
// "Thành phố Cần Thơ (92)" -> { name: "Thành phố Cần Thơ", code: 92 }
function nameAndCode(s) {
  const m = clean(s).match(/^(.*?)\s*\((\d+)\)$/)
  return m ? { name: m[1], code: Number(m[2]) } : null
}
const toCode = (s) => (/^\d+$/.test(clean(s)) ? Number(clean(s)) : null)
// ghi chú của Cục Thống kê -> phạm vi: xã cũ nhập TOÀN BỘ hay MỘT PHẦN vào xã mới
const scopeOf = (note) => (/một\s*phần|phần còn lại/i.test(clean(note).replace(/Nhâp/i, 'Nhập')) ? 'PARTIAL' : 'FULL')
const fullPopulation = (note) => /toàn bộ dân số/i.test(clean(note))

// ---------- đọc dữ liệu ----------
const xlsxBuffer = readFileSync(xlsxPath)
const rows = readWorkbook(xlsxBuffer)('Tổng hợp_không merge')
const header = rows.findIndex((r) => r && clean(r[2]) === 'Mã Xã mới' && clean(r[4]) === 'Mã Xã cũ')
if (header < 0) throw new Error('Không thấy dòng tiêu đề "Mã Xã mới" / "Mã Xã cũ": cấu trúc file đã đổi?')

const oldLegacy = existsSync(LEGACY_OUT) ? JSON.parse(readFileSync(LEGACY_OUT, 'utf8')) : []
const keepName = { province: new Map(), district: new Map(), ward: new Map() }
for (const p of oldLegacy) {
  keepName.province.set(p.code, p.name)
  for (const d of p.districts) {
    keepName.district.set(d.code, d.name)
    for (const w of d.wards ?? []) keepName.ward.set(w.code, w.name)
  }
}

const newProvinces = new Map() // code -> name
const newWards = new Map() // code -> { name, provinceCode }
const legacy = new Map() // oldProvinceCode -> { name, districts: Map(code -> { name, wards: Map(code -> name) }) }
const byOldWard = new Map() // oldWardCode -> [{ w, scope, pop }]
const byOldDistrict = new Map() // huyện không có cấp xã -> [{ w, scope }]
const skipped = []

for (const r of rows.slice(header + 1)) {
  if (!r) continue
  const newProv = nameAndCode(r[0])
  const newWardCode = toCode(r[2])
  const district = nameAndCode(r[6])
  const oldProv = nameAndCode(r[7])
  if (!newProv || newWardCode === null) continue // dòng tiêu đề nhóm tỉnh
  newProvinces.set(newProv.code, newProv.name)
  newWards.set(newWardCode, { name: clean(r[1]), provinceCode: newProv.code })
  if (!district || !oldProv) {
    skipped.push(`thiếu huyện/tỉnh cũ: ${JSON.stringify(r)}`)
    continue
  }
  if (!legacy.has(oldProv.code)) legacy.set(oldProv.code, { name: oldProv.name, districts: new Map() })
  const p = legacy.get(oldProv.code)
  if (!p.districts.has(district.code)) p.districts.set(district.code, { name: district.name, wards: new Map() })
  const d = p.districts.get(district.code)

  const oldWardCode = toCode(r[4])
  const note = r[5]
  if (oldWardCode === null) {
    // cả huyện thành đặc khu (huyện không có cấp xã), hoặc vùng bãi bồi không thuộc xã cũ nào (bỏ qua, khách không chọn được)
    if (/sắp xếp toàn bộ huyện/i.test(clean(note))) {
      if (!byOldDistrict.has(district.code)) byOldDistrict.set(district.code, [])
      byOldDistrict.get(district.code).push({ w: newWardCode, scope: 'FULL', pop: false })
    } else {
      skipped.push(`không có mã xã cũ: ${clean(r[3])} -> ${clean(r[1])}`)
    }
    continue
  }
  d.wards.set(oldWardCode, clean(r[3]))
  if (!byOldWard.has(oldWardCode)) byOldWard.set(oldWardCode, [])
  const list = byOldWard.get(oldWardCode)
  if (!list.some((c) => c.w === newWardCode)) list.push({ w: newWardCode, scope: scopeOf(note), pop: fullPopulation(note) })
}

// ---------- sửa huyện bị ghi nhầm tỉnh cũ ----------
// File chính thức có vài dòng ghi cột "Tỉnh cũ" sai (vd 1 phường của TP. Tân An, Long An lại ghi Tiền Giang), làm một huyện
// xuất hiện dưới 2 tỉnh. Mã huyện là duy nhất toàn quốc nên gom về MỘT tỉnh: theo file cũ nếu có, không thì theo đa số xã.
const fixedDistricts = []
const districtHome = new Map()
for (const p of oldLegacy) for (const d of p.districts) districtHome.set(d.code, p.code)
const owners = new Map() // districtCode -> [provinceCode]
for (const [pCode, p] of legacy) for (const dCode of p.districts.keys()) owners.set(dCode, [...(owners.get(dCode) ?? []), pCode])
for (const [dCode, pCodes] of owners) {
  if (pCodes.length < 2) continue
  const home = districtHome.get(dCode)
    ?? pCodes.reduce((a, b) => (legacy.get(a).districts.get(dCode).wards.size >= legacy.get(b).districts.get(dCode).wards.size ? a : b))
  const target = legacy.get(home).districts.get(dCode)
  for (const pCode of pCodes.filter((c) => c !== home)) {
    const stray = legacy.get(pCode).districts.get(dCode)
    for (const [wCode, wName] of stray.wards) target.wards.set(wCode, wName)
    legacy.get(pCode).districts.delete(dCode)
    fixedDistricts.push(`huyện ${dCode} ${target.name}: ${stray.wards.size} xã ghi nhầm tỉnh ${pCode}, gom về tỉnh ${home}`)
  }
}

// ---------- gợi ý xã mặc định cho xã cũ bị chia ----------
const hintDefault = new Map() // oldWardCode -> newWardCode
if (hintCsvPath) {
  const lines = readFileSync(hintCsvPath, 'utf8').split(/\r?\n/)
  // CSV có trường trong ngoặc kép chứa dấu phẩy: tách đơn giản theo ngoặc kép
  const split = (line) => {
    const out = []
    let cur = ''
    let q = false
    for (const ch of line) {
      if (ch === '"') q = !q
      else if (ch === ',' && !q) { out.push(cur); cur = '' } else cur += ch
    }
    out.push(cur)
    return out
  }
  const h = split(lines[0])
  const iWard = h.indexOf('wardCode')
  const iNew = h.indexOf('newWardCode')
  const iDef = h.indexOf('isDefaultNewWard')
  for (const line of lines.slice(1)) {
    const f = split(line)
    if (f.length !== h.length || f[iDef] !== 'True' || !f[iWard]) continue
    hintDefault.set(Math.round(Number(f[iWard])), Math.round(Number(f[iNew])))
  }
}

// thứ tự ứng viên: mặc định đứng đầu. Ưu tiên: duy nhất > "toàn bộ dân số" > gợi ý cộng đồng > nhập toàn bộ > thứ tự trong file
const defaultSource = { single: 0, population: 0, hint: 0, full: 0, first: 0 }
function ordered(oldCode, list) {
  let pick
  if (list.length === 1) { pick = list[0]; defaultSource.single++ }
  else if (list.filter((c) => c.pop).length === 1) { pick = list.find((c) => c.pop); defaultSource.population++ }
  else if (list.some((c) => c.w === hintDefault.get(oldCode))) { pick = list.find((c) => c.w === hintDefault.get(oldCode)); defaultSource.hint++ }
  else if (list.filter((c) => c.scope === 'FULL').length === 1) { pick = list.find((c) => c.scope === 'FULL'); defaultSource.full++ }
  else { pick = list[0]; defaultSource.first++ }
  return [pick, ...list.filter((c) => c !== pick)].map((c) => ({ w: c.w, s: c.scope }))
}

// ---------- huyện đảo: mọi xã mới mà huyện cũ đổ vào đều là "Đặc khu" ----------
const isSpecialZone = (code) => /^Đặc khu\b/i.test(newWards.get(code)?.name ?? '')
const islandOldDistricts = []
for (const p of legacy.values()) {
  for (const [dCode, d] of p.districts) {
    const targets = [...d.wards.keys()].flatMap((w) => byOldWard.get(w).map((c) => c.w))
      .concat((byOldDistrict.get(dCode) ?? []).map((c) => c.w))
    if (targets.length > 0 && targets.every(isSpecialZone)) islandOldDistricts.push(dCode)
  }
}

// ---------- ghi file ----------
const sortByCode = (a, b) => a.code - b.code
const legacyJson = [...legacy].map(([code, p]) => ({
  code,
  name: keepName.province.get(code) ?? p.name,
  districts: [...p.districts].map(([dCode, d]) => ({
    code: dCode,
    name: keepName.district.get(dCode) ?? d.name,
    wards: [...d.wards].map(([wCode, wName]) => ({ code: wCode, name: keepName.ward.get(wCode) ?? wName })).sort(sortByCode),
  })).sort(sortByCode),
})).sort(sortByCode)

const mapping = {
  source: {
    name: 'Cục Thống kê - Bảng chuyển đổi đơn vị hành chính mới - cũ (hiệu lực 01/07/2025), sheet "Tổng hợp_không merge"',
    url: SOURCE_URL,
    sha256: createHash('sha256').update(xlsxBuffer).digest('hex'),
    defaultHints: hintCsvPath ? HINT_SOURCE : null,
    generatedAt: new Date().toISOString().slice(0, 10),
  },
  // s: FULL = xã cũ nhập toàn bộ vào xã mới, PARTIAL = chỉ một phần; ứng viên đầu tiên là mặc định
  provinces: [...newProvinces].map(([code, name]) => ({ code, name })).sort(sortByCode),
  wards: [...newWards].map(([code, w]) => ({ code, name: w.name, provinceCode: w.provinceCode })).sort(sortByCode),
  oldWards: Object.fromEntries([...byOldWard].sort((a, b) => a[0] - b[0]).map(([code, list]) => [code, ordered(code, list)])),
  oldDistricts: Object.fromEntries([...byOldDistrict].map(([code, list]) => [code, list.map((c) => ({ w: c.w, s: c.scope }))])),
  islandOldDistricts: islandOldDistricts.sort((a, b) => a - b),
}

// file JSON một dòng mỗi tỉnh (giống file cũ) cho diff gọn; xuống dòng CRLF như các file khác trong repo
const crlf = (s) => s.replace(/\n/g, '\r\n')
writeFileSync(LEGACY_OUT, crlf('[\n' + legacyJson.map((p) => JSON.stringify(p)).join(',\n') + '\n]\n'))
writeFileSync(MAPPING_OUT, crlf(JSON.stringify(mapping).replace(/("oldWards":\{|"wards":\[|"provinces":\[)/g, '$1\n') + '\n'))

// ---------- báo cáo ----------
const oldWardTotal = legacyJson.reduce((n, p) => n + p.districts.reduce((m, d) => m + d.wards.length, 0), 0)
const split = [...byOldWard.values()].filter((l) => l.length > 1).length
const removed = [...keepName.ward.keys()].filter((c) => !byOldWard.has(c))
const added = [...byOldWard.keys()].filter((c) => !keepName.ward.has(c))
console.log(`Cũ: ${legacyJson.length} tỉnh, ${legacyJson.reduce((n, p) => n + p.districts.length, 0)} huyện, ${oldWardTotal} xã`)
console.log(`Mới: ${newProvinces.size} tỉnh, ${newWards.size} xã`)
console.log(`Xã cũ bị chia: ${split}; nguồn chọn mặc định: ${JSON.stringify(defaultSource)}`)
console.log(`Huyện cũ không có cấp xã -> đặc khu: ${[...byOldDistrict.keys()].join(', ')}`)
console.log(`Huyện đảo (phụ phí): ${islandOldDistricts.map((c) => `${c} ${keepName.district.get(c) ?? ''}`).join('; ')}`)
console.log(`So với file cũ: bỏ ${removed.length} xã không còn trong bảng chính thức, thêm ${added.length} xã`)
if (removed.length) console.log('  bỏ:', removed.map((c) => `${c} ${keepName.ward.get(c)}`).join('; '))
if (added.length) console.log('  thêm:', added.join(', '))
if (fixedDistricts.length) console.log(`Sửa ${fixedDistricts.length} huyện ghi nhầm tỉnh cũ:\n  ${fixedDistricts.join('\n  ')}`)
if (skipped.length) console.log(`Bỏ qua ${skipped.length} dòng:\n  ${skipped.join('\n  ')}`)
