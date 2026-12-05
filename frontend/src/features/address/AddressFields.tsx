import { useEffect, useId, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { useQuery } from '@tanstack/react-query'
import { locationApi } from '@/api/endpoints'
import type { ProvinceOption } from '@/api/types'
import { DropdownSelect } from '@/components/ui/DropdownSelect'
import { Field, Input } from '@/components/ui/Field'
import { MENU_ITEM, MENU_PANEL } from '@/components/ui/menuStyles'
import { normalizeSearch } from '@/lib/search'
import { defaultNewCandidate, newAddressQueryParams, type AddressValue } from './address'

// dữ liệu địa chính cố định: tải một lần mỗi phiên
const STATIC = { staleTime: Infinity, gcTime: Infinity } as const

type Errors = Partial<Record<keyof AddressValue, string>>

/**
 * Bộ chọn địa chỉ 3 cấp (63 tỉnh/thành trước sáp nhập): tỉnh có ô gõ tìm không dấu, chọn tỉnh mới mở huyện,
 * chọn huyện mới mở xã; đổi cấp trên thì xoá lựa chọn cấp dưới. Kèm ô địa chỉ chi tiết và gợi ý địa giới mới 07/2025.
 */
export function AddressFields({
  value,
  onChange,
  errors = {},
  idPrefix,
  allowNewWardSelect = false,
  onNewWardChange,
}: {
  value: AddressValue
  onChange: (patch: Partial<AddressValue>) => void
  errors?: Errors
  idPrefix: string
  // bật ở trang thanh toán để khách chọn xã mới khi xã cũ bị chia; ở trang tài khoản chỉ hiện dòng gợi ý
  allowNewWardSelect?: boolean
  onNewWardChange?: (newWardCode: number | undefined) => void
}) {
  const provinces = useQuery({ queryKey: ['locations', 'provinces'], queryFn: locationApi.provinces, ...STATIC })
  const provinceCode = Number(value.provinceCode) || 0
  const districtCode = Number(value.districtCode) || 0
  const districts = useQuery({
    queryKey: ['locations', 'districts', provinceCode],
    queryFn: () => locationApi.districts(provinceCode),
    enabled: provinceCode > 0,
    ...STATIC,
  })
  const wards = useQuery({
    queryKey: ['locations', 'wards', districtCode],
    queryFn: () => locationApi.wards(districtCode),
    enabled: districtCode > 0 && value.wardRequired,
    ...STATIC,
  })

  const lookupParams = newAddressQueryParams(value)
  const lookupKey = lookupParams ? `${lookupParams.districtCode}:${lookupParams.wardCode ?? ''}` : ''
  const newAddress = useQuery({
    queryKey: ['locations', 'new-address', lookupParams?.districtCode ?? 0, lookupParams?.wardCode ?? null],
    queryFn: () => locationApi.newAddress(lookupParams!.districtCode, lookupParams!.wardCode),
    enabled: lookupParams !== null,
    retry: false,
    ...STATIC,
  })

  // lựa chọn thủ công của khách khi xã cũ bị chia; wardCode = null nghĩa là chọn "Tôi không chắc"
  const [manualChoice, setManualChoice] = useState<{ key: string; wardCode: number | null } | null>(null)

  const lookup = !newAddress.isError ? newAddress.data : undefined
  const defaultCandidate = defaultNewCandidate(lookup)
  const hasManual = manualChoice !== null && manualChoice.key === lookupKey
  const isUnsure = hasManual && manualChoice.wardCode === null
  const chosenCandidate = !lookup
    ? undefined
    : isUnsure
      ? undefined
      : hasManual
        ? (lookup.candidates.find((c) => c.wardCode === manualChoice.wardCode) ?? defaultCandidate)
        : defaultCandidate
  const hintCandidate = chosenCandidate ?? defaultCandidate
  const effectiveNewWardCode =
    allowNewWardSelect && lookup?.split ? chosenCandidate?.wardCode : undefined

  useEffect(() => {
    onNewWardChange?.(effectiveNewWardCode)
  }, [effectiveNewWardCode, onNewWardChange])

  const resetNewWardChoice = () => {
    setManualChoice(null)
    onNewWardChange?.(undefined)
  }

  return (
    <div className="grid gap-4 sm:grid-cols-3">
      <Field label="Tỉnh / thành phố" htmlFor={`${idPrefix}-province`} required error={errors.provinceCode}>
        <ProvinceCombobox
          id={`${idPrefix}-province`}
          provinces={provinces.data ?? []}
          loading={provinces.isPending}
          value={provinceCode}
          invalid={Boolean(errors.provinceCode)}
          onSelect={(code) => {
            if (code === provinceCode) return
            resetNewWardChoice()
            onChange({ provinceCode: String(code), districtCode: '', wardCode: '', wardRequired: true })
          }}
        />
      </Field>
      <Field label="Quận / huyện" htmlFor={`${idPrefix}-district`} required error={errors.districtCode}>
        <DropdownSelect
          id={`${idPrefix}-district`}
          value={value.districtCode}
          placeholder="Chọn quận/huyện"
          disabled={!provinceCode || districts.isPending}
          invalid={Boolean(errors.districtCode)}
          options={(districts.data ?? []).map((d) => ({ value: String(d.code), label: d.name }))}
          onChange={(code) => {
            const district = districts.data?.find((d) => d.code === Number(code))
            resetNewWardChoice()
            onChange({ districtCode: code, wardCode: '', wardRequired: district?.hasWards ?? true })
          }}
        />
      </Field>
      <Field label="Phường / xã" htmlFor={`${idPrefix}-ward`} required={value.wardRequired} error={errors.wardCode}>
        <DropdownSelect
          id={`${idPrefix}-ward`}
          value={value.wardCode}
          // huyện đảo (Côn Đảo, Lý Sơn...) không có cấp xã nên không cần chọn
          placeholder={districtCode && !value.wardRequired ? 'Không có phường/xã' : 'Chọn phường/xã'}
          disabled={!districtCode || !value.wardRequired || wards.isPending}
          invalid={Boolean(errors.wardCode)}
          options={(wards.data ?? []).map((w) => ({ value: String(w.code), label: w.name }))}
          onChange={(code) => {
            resetNewWardChoice()
            onChange({ wardCode: code })
          }}
        />
      </Field>
      <Field
        label="Địa chỉ chi tiết (số nhà, tên đường)"
        htmlFor={`${idPrefix}-detail`}
        required
        error={errors.addressDetail}
        className="sm:col-span-3"
      >
        <Input
          id={`${idPrefix}-detail`}
          autoComplete="address-line1"
          placeholder="VD: 12 Nguyễn Văn Cừ"
          maxLength={255}
          value={value.addressDetail}
          invalid={Boolean(errors.addressDetail)}
          onChange={(e) => onChange({ addressDetail: e.target.value })}
        />
      </Field>
      {hintCandidate && (
        <div className="rounded-xl border border-line bg-muted/50 px-3.5 py-2.5 sm:col-span-3">
          <p className="text-[13px] text-ink-2">
            {`Theo địa giới mới (từ 01/07/2025): ${hintCandidate.wardName}, ${hintCandidate.provinceName}`}
          </p>
          {allowNewWardSelect && lookup?.split && (
            <div className="mt-2 border-t border-line pt-2">
              <p id={`${idPrefix}-new-ward-label`} className="text-[13px] font-semibold text-ink-2">
                Địa chỉ cũ của bạn nay thuộc một trong các xã/phường sau — chọn nơi bạn ở
              </p>
              <div role="radiogroup" aria-labelledby={`${idPrefix}-new-ward-label`} className="mt-1.5 space-y-1.5">
                {lookup.candidates.map((c) => (
                  <label key={c.wardCode} className="flex cursor-pointer items-center gap-2 text-[13.5px] text-ink">
                    <input
                      type="radio"
                      name={`${idPrefix}-new-ward`}
                      checked={!isUnsure && chosenCandidate?.wardCode === c.wardCode}
                      onChange={() => {
                        setManualChoice({ key: lookupKey, wardCode: c.wardCode })
                        onNewWardChange?.(c.wardCode)
                      }}
                      className="accent-primary"
                    />
                    <span>{`${c.wardName}, ${c.provinceName}`}</span>
                  </label>
                ))}
                <label className="flex cursor-pointer items-center gap-2 text-[13.5px] text-ink-2">
                  <input
                    type="radio"
                    name={`${idPrefix}-new-ward`}
                    checked={isUnsure}
                    onChange={() => {
                      setManualChoice({ key: lookupKey, wardCode: null })
                      onNewWardChange?.(undefined)
                    }}
                    className="accent-primary"
                  />
                  <span>Tôi không chắc</span>
                </label>
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  )
}

// "Thành phố Cần Thơ" -> "Cần Thơ": sắp xếp theo tên riêng, không theo "Tỉnh" / "Thành phố"
function shortName(name: string): string {
  return name.replace(/^(Tỉnh|Thành phố)\s+/, '')
}

// ô chọn tỉnh vừa là dropdown (bấm để mở danh sách) vừa gõ tìm được: "can tho", "hcm"... không dấu vẫn ra;
// lên / xuống để chọn, Enter để lấy, Esc để đóng
function ProvinceCombobox({
  id,
  provinces,
  loading,
  value,
  invalid,
  onSelect,
}: {
  id: string
  provinces: ProvinceOption[]
  loading: boolean
  value: number
  invalid: boolean
  onSelect: (code: number) => void
}) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const listRef = useRef<HTMLUListElement>(null)
  const listId = useId()

  const sorted = useMemo(
    () =>
      provinces
        .map((p) => ({ ...p, key: normalizeSearch(p.name) }))
        .sort((a, b) => shortName(a.name).localeCompare(shortName(b.name), 'vi')),
    [provinces],
  )
  const q = normalizeSearch(query)
  // "hcm" / "tp hcm" / "sai gon" cho TP. Hồ Chí Minh
  const aliasHcm = /^(tp ?)?hcm$|^sai ?gon$|^sg$/.test(q)
  const filtered = q ? sorted.filter((p) => p.key.includes(q) || (aliasHcm && p.code === 79)) : sorted
  const selected = provinces.find((p) => p.code === value)

  const choose = (code: number) => {
    onSelect(code)
    setOpen(false)
    setQuery('')
  }

  const moveActive = (next: number) => {
    setActive(next)
    listRef.current?.children[next]?.scrollIntoView({ block: 'nearest' })
  }

  const onKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Escape') {
      setOpen(false)
      setQuery('')
    } else if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
      e.preventDefault()
      if (!open) {
        setOpen(true)
        return
      }
      const step = e.key === 'ArrowDown' ? 1 : -1
      if (filtered.length) moveActive((active + step + filtered.length) % filtered.length)
    } else if (e.key === 'Enter' && open) {
      // không gửi form khi đang chọn tỉnh
      e.preventDefault()
      if (filtered[active]) choose(filtered[active].code)
    }
  }

  return (
    <div className="relative">
      <Input
        className="cursor-pointer pr-9"
        id={id}
        role="combobox"
        aria-expanded={open}
        aria-controls={listId}
        aria-autocomplete="list"
        aria-activedescendant={open && filtered[active] ? `${listId}-${filtered[active].code}` : undefined}
        autoComplete="off"
        disabled={loading}
        invalid={invalid}
        placeholder={open && selected ? selected.name : 'Chọn tỉnh/thành'}
        value={open ? query : (selected?.name ?? '')}
        onFocus={() => {
          setOpen(true)
          setActive(0)
        }}
        // đã chọn xong (danh sách đóng) mà bấm lại vào ô thì mở lại danh sách
        onClick={() => setOpen(true)}
        onBlur={() => {
          setOpen(false)
          setQuery('')
        }}
        onChange={(e) => {
          // danh sách đang đóng (vừa chọn xong) thì ô đang hiện tên tỉnh: gõ tiếp là tìm lại từ đầu
          const native = e.nativeEvent as InputEvent
          setQuery(open ? e.target.value : (native.data ?? ''))
          setOpen(true)
          setActive(0)
        }}
        onKeyDown={onKeyDown}
      />
      <span
        className={`pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-ink-muted transition ${open ? 'rotate-180' : ''}`}
        aria-hidden
      >
        <svg viewBox="0 0 10 6" width="10" height="6">
          <path d="M1 1l4 4 4-4" stroke="currentColor" strokeWidth="1.6" fill="none" strokeLinecap="round" />
        </svg>
      </span>
      {open && (
        <ul
          ref={listRef}
          id={listId}
          role="listbox"
          // giữ focus ở ô nhập để onBlur không đóng danh sách trước khi bấm xong
          onMouseDown={(e) => e.preventDefault()}
          className={`absolute inset-x-0 top-full z-40 mt-2 max-h-72 overflow-y-auto ${MENU_PANEL}`}
        >
          {filtered.length === 0 ? (
            <li className="px-3 py-2 text-[14px] text-ink-muted">Không tìm thấy tỉnh/thành</li>
          ) : (
            filtered.map((p, i) => (
              <li
                key={p.code}
                id={`${listId}-${p.code}`}
                role="option"
                aria-selected={p.code === value}
                onMouseEnter={() => setActive(i)}
                onClick={() => choose(p.code)}
                className={`${MENU_ITEM} cursor-pointer ${i === active ? 'bg-muted text-ink' : ''} ${
                  p.code === value ? 'font-semibold !text-primary' : ''
                }`}
              >
                {p.name}
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  )
}
