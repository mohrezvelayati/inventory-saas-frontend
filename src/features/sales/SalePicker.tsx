import { useQuery } from '@tanstack/react-query'
import { useEffect, useId, useRef, useState } from 'react'
import { SearchBox } from '../../components/UI'
import type { PaginatedResponse } from '../../types/api'

type PickerProps<T extends { id: number }> = {
  label: string
  placeholder: string
  queryScope: 'products' | 'customers'
  fetchPage: (filters: { search: string; page: number }) => Promise<PaginatedResponse<T>>
  getLabel: (item: T) => string
  selected: T | null
  onSelect: (item: T | null) => void
  clearLabel?: string
}

export function SalePicker<T extends { id: number }>(props: PickerProps<T>) {
  const { label, selected, getLabel, onSelect } = props
  const [open, setOpen] = useState(false)
  const panelId = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const close = () => { setOpen(false); trigger.current?.focus() }

  return <div className="sale-picker" onKeyDown={(event) => {
    if (open && event.key === 'Escape') { event.preventDefault(); close() }
  }}>
    <button ref={trigger} type="button" className="secondary-button" aria-expanded={open} aria-controls={open ? panelId : undefined} onClick={() => setOpen(!open)}>
      {label}{selected ? `: ${getLabel(selected)}` : ''}
    </button>
    {open && <div id={panelId} className="sale-picker-panel">
      <PickerResults {...props} onSelect={(item) => { onSelect(item); close() }} />
    </div>}
  </div>
}

function PickerResults<T extends { id: number }>({ placeholder, queryScope, fetchPage, getLabel, selected, onSelect, clearLabel }: PickerProps<T>) {
  const [input, setInput] = useState('')
  const [search, setSearch] = useState('')
  const [page, setPage] = useState(1)
  const waiting = input.trim() !== search
  useEffect(() => {
    if (!waiting) return
    const timer = window.setTimeout(() => { setSearch(input.trim()); setPage(1) }, 250)
    return () => window.clearTimeout(timer)
  }, [input, waiting])
  const result = useQuery({ queryKey: [queryScope, 'sale-picker', search, page], queryFn: () => fetchPage({ search, page }), retry: false })

  return <>
    <SearchBox placeholder={placeholder} value={input} onChange={setInput} />
    {clearLabel && selected && <button type="button" className="secondary-button" onClick={() => onSelect(null)}>{clearLabel}</button>}
    {waiting || result.isPending ? <p role="status">در حال دریافت نتایج…</p> : result.isError ? <>
      <p role="alert">دریافت فهرست ناموفق بود.</p>
      <button type="button" className="secondary-button" onClick={() => void result.refetch()}>تلاش دوباره</button>
    </> : <>
      {result.data.results.length === 0 ? <p role="status">موردی پیدا نشد.</p> : <ul>
        {result.data.results.map((item) => <li key={item.id}>
          <button type="button" className="secondary-button" aria-pressed={item.id === selected?.id} onClick={() => onSelect(item)}>{getLabel(item)}</button>
        </li>)}
      </ul>}
      {(result.data.next || result.data.previous) && <nav aria-label="صفحه‌بندی نتایج">
        <button type="button" className="secondary-button" disabled={!result.data.previous} onClick={() => setPage(page - 1)}>صفحه قبل</button>
        <button type="button" className="secondary-button" disabled={!result.data.next} onClick={() => setPage(page + 1)}>صفحه بعد</button>
      </nav>}
    </>}
  </>
}
