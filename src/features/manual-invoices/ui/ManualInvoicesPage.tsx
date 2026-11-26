import { useEffect, useMemo, useRef, useState } from 'react'
import { useReactToPrint } from 'react-to-print'
import { formatCop } from '../../../shared/utils/currency'
import { formatDateTimeColombia, getTodayIsoDateColombia } from '../../../shared/utils/dateTime'
import { createClientId } from '../../../shared/utils/id'
import { formatCopInput, parseCopIntegerInput, parseIntegerInput } from '../../../shared/utils/numberInput'
import { useAuthStore } from '../../auth/model/useAuthStore'
import {
  useCreateManualInvoiceMutation,
  useManualCustomerCreditBalanceQuery,
  useManualInvoiceKpisQuery,
  useManualInvoicesQuery,
  useUpdateManualInvoiceMutation,
  useVoidManualInvoiceMutation,
  useManualInvoicePaymentKpisQuery,
} from '../model/useManualInvoicesQueries'
import type { ManualInvoiceRow, ManualPaymentMethod } from '../model/manualInvoices.types'
import { useDiscountPinConfigQuery } from '../../pos/model/usePosQueries'
import { findPosVariantByCode } from '../../pos/services/posService'
import { validateDiscountPin } from '../../pos/services/discountPinService'
import { useLayawayKpisQuery } from '../../layaways/model/useLayawayQueries'
import { ManualInvoiceReceipt } from './ManualInvoiceReceipt'
import { CustomerPicker } from '../../customers/ui/CustomerPicker'
import { Edit2, Printer, Trash2 } from 'lucide-react'


interface DraftItem {
  id: string
  description: string
  quantity: number
  unitPrice: number
  discount: number
  costPrice?: number
  minSalePrice?: number
  variantId?: string
}

function paymentLabel(method: ManualPaymentMethod) {
  switch (method) {
    case 'cash':
      return 'Efectivo'
    case 'addi':
      return 'Addi'
    case 'credilondon':
      return 'Credilondon'
    case 'dataphone':
      return 'Datáfono'
    case 'bancolombia':
      return 'Bancolombia'
    case 'daviplata':
      return 'Daviplata'
    case 'nequi':
      return 'Nequi'
    case 'rapirecarga':
      return 'Rapirecarga'
    case 'mixed':
      return 'Mixto'
    default:
      return method
  }
}

function createDraftItem(): DraftItem {
  return {
    id: createClientId(),
    description: '',
    quantity: 1,
    unitPrice: 0,
    discount: 0,
  }
}



export function ManualInvoicesPage() {
  const user = useAuthStore((state) => state.user)
  const isAdminUser = user?.role === 'admin' || user?.role === 'super_admin'
  const [filterDate, setFilterDate] = useState(getTodayIsoDateColombia)
  const paymentKpisQuery = useManualInvoicePaymentKpisQuery(user?.storeId, isAdminUser, filterDate)
  const [customerName, setCustomerName] = useState('')
  const [customerPhone, setCustomerPhone] = useState('')
  const [discountAuthorizedBy, setDiscountAuthorizedBy] = useState<string | null>(null)
  const [pinModalOpen, setPinModalOpen] = useState(false)
  const [pinInput, setPinInput] = useState('')
  const [pinFeedback, setPinFeedback] = useState<string | null>(null)
  const [isPinValidating, setIsPinValidating] = useState(false)
  const [paymentMethod, setPaymentMethod] = useState<ManualPaymentMethod>('cash')
  const [paymentReference, setPaymentReference] = useState('')
  const [applyCreditAmount, setApplyCreditAmount] = useState(0)
  const [feedback, setFeedback] = useState<string | null>(null)
  const [draftItems, setDraftItems] = useState<DraftItem[]>([createDraftItem()])
  const [selectedInvoice, setSelectedInvoice] = useState<ManualInvoiceRow | null>(null)
  const [invoiceForEdit, setInvoiceForEdit] = useState<ManualInvoiceRow | null>(null)
  const [editCustomerName, setEditCustomerName] = useState('')
  const [editCustomerPhone, setEditCustomerPhone] = useState('')
  const [editPaymentMethod, setEditPaymentMethod] = useState<ManualPaymentMethod>('cash')
  const [editPaymentReference, setEditPaymentReference] = useState('')
  const [mixedFirstMethod, setMixedFirstMethod] = useState<ManualPaymentMethod>('cash')
  const [mixedFirstAmount, setMixedFirstAmount] = useState(0)
  const [mixedSecondMethod, setMixedSecondMethod] = useState<ManualPaymentMethod>('addi')
  const [mixedSecondAmount, setMixedSecondAmount] = useState(0)
  const [editMixedFirstMethod, setEditMixedFirstMethod] = useState<ManualPaymentMethod>('cash')
  const [editMixedFirstAmount, setEditMixedFirstAmount] = useState(0)
  const [editMixedSecondMethod, setEditMixedSecondMethod] = useState<ManualPaymentMethod>('addi')
  const [editMixedSecondAmount, setEditMixedSecondAmount] = useState(0)
  const [invoiceForDelete, setInvoiceForDelete] = useState<ManualInvoiceRow | null>(null)
  const [invoiceSearch, setInvoiceSearch] = useState('')
  const receiptRef = useRef<HTMLDivElement>(null)
  const barcodeRef = useRef<HTMLInputElement>(null)
  const [barcodeInput, setBarcodeInput] = useState('')
  const [barcodeFeedback, setBarcodeFeedback] = useState<{ type: 'ok' | 'err'; msg: string } | null>(null)
  const [isBarcodeSearching, setIsBarcodeSearching] = useState(false)

  const invoicesQuery = useManualInvoicesQuery(user?.storeId)
  const manualKpisQuery = useManualInvoiceKpisQuery(user?.storeId, isAdminUser, filterDate)
  const layawayKpisQuery = useLayawayKpisQuery(user?.storeId, isAdminUser, filterDate)
  const createMutation = useCreateManualInvoiceMutation(user?.storeId)
  const updateMutation = useUpdateManualInvoiceMutation(user?.storeId)
  const voidMutation = useVoidManualInvoiceMutation(user?.storeId)
  const customerCreditBalanceQuery = useManualCustomerCreditBalanceQuery(user?.storeId, customerPhone)
  const discountPinQuery = useDiscountPinConfigQuery(user?.storeId)
  const pinRequired =
    discountPinQuery.data?.enabled === true && discountPinQuery.data?.hasPin === true
  const isSelectedToday = filterDate === getTodayIsoDateColombia()
  const selectedDateObj = useMemo(() => new Date(`${filterDate}T12:00:00`), [filterDate])
  const formattedSelectedDay = useMemo(() => {
    return new Intl.DateTimeFormat('es-CO', {
      timeZone: 'America/Bogota',
      day: 'numeric',
      month: 'short',
    }).format(selectedDateObj)
  }, [selectedDateObj])
  const formattedSelectedMonth = useMemo(() => {
    const m = new Intl.DateTimeFormat('es-CO', {
      timeZone: 'America/Bogota',
      month: 'long',
    }).format(selectedDateObj)
    return m.charAt(0).toUpperCase() + m.slice(1)
  }, [selectedDateObj])
  const selectedYear = filterDate.slice(0, 4)

  const handlePrint = useReactToPrint({
    contentRef: receiptRef,
    documentTitle: selectedInvoice?.invoice_number ?? 'factura-manual',
    pageStyle: '@page { size: 56mm auto; margin: 0mm; } @media print { html { height: auto !important; min-height: 0 !important; overflow: visible !important; } body { margin: 0 !important; padding: 0 !important; height: auto !important; min-height: 0 !important; overflow: visible !important; background: white !important; color: black !important; } }',
  })

  const subtotal = useMemo(() => {
    return draftItems.reduce((acc, item) => acc + item.quantity * item.unitPrice, 0)
  }, [draftItems])

  const totalCost = useMemo(() => {
    return draftItems.reduce((acc, item) => acc + (item.costPrice ?? 0) * item.quantity, 0)
  }, [draftItems])

  const discountTotal = useMemo(() => {
    return draftItems.reduce((acc, item) => acc + (item.discount ?? 0), 0)
  }, [draftItems])

  const maxAllowedDiscount = useMemo(() => {
    return Math.max(0, Number((subtotal - totalCost).toFixed(2)))
  }, [subtotal, totalCost])

  const total = useMemo(() => {
    return Math.max(0, subtotal - discountTotal)
  }, [discountTotal, subtotal])

  const customerCreditBalance = Math.max(0, Number(customerCreditBalanceQuery.data ?? 0))
  const maxCreditApplicable = Math.min(total, customerCreditBalance)
  const totalDue = Math.max(0, total - applyCreditAmount)

  const allowsPaymentReference =
    paymentMethod !== 'cash' && paymentMethod !== 'mixed'
  const editAllowsPaymentReference =
    editPaymentMethod !== 'cash' && editPaymentMethod !== 'mixed'

  useEffect(() => {
    if (!allowsPaymentReference && paymentReference) {
      setPaymentReference('')
    }
  }, [allowsPaymentReference, paymentReference])

  useEffect(() => {
    if (!editAllowsPaymentReference && editPaymentReference) {
      setEditPaymentReference('')
    }
  }, [editAllowsPaymentReference, editPaymentReference])

  useEffect(() => {
    if (!customerPhone.trim() && applyCreditAmount > 0) {
      setApplyCreditAmount(0)
    }
  }, [customerPhone, applyCreditAmount])

  useEffect(() => {
    if (applyCreditAmount > maxCreditApplicable) {
      setApplyCreditAmount(maxCreditApplicable)
    }
  }, [applyCreditAmount, maxCreditApplicable])

  useEffect(() => {
    if (!barcodeFeedback) return
    const t = setTimeout(() => setBarcodeFeedback(null), 2500)
    return () => clearTimeout(t)
  }, [barcodeFeedback])

  function updateDraftItem(id: string, field: keyof DraftItem, value: string | number) {
    setDraftItems((prev) =>
      prev.map((item) => {
        if (item.id !== id) {
          return item
        }

        return {
          ...item,
          [field]: value,
        }
      }),
    )
  }

  function addDraftItem() {
    setDraftItems((prev) => [...prev, createDraftItem()])
  }

  function removeDraftItem(id: string) {
    setDraftItems((prev) => {
      const next = prev.filter((item) => item.id !== id)
      return next.length === 0 ? [createDraftItem()] : next
    })
  }

  async function addByBarcode(code: string) {
    const trimmed = code.trim().toUpperCase()
    if (!trimmed || isBarcodeSearching) return
    if (!user?.storeId) {
      setBarcodeFeedback({ type: 'err', msg: 'No hay una tienda activa para buscar el código.' })
      return
    }

    setIsBarcodeSearching(true)
    setBarcodeFeedback(null)

    try {
      const match = await findPosVariantByCode(user.storeId, trimmed)
      if (!match) {
        setBarcodeFeedback({ type: 'err', msg: `No encontrado en inventario: ${trimmed}` })
        return
      }

      const stock = match.inventory_stock?.[0]?.quantity_on_hand ?? 0
      const existing = draftItems.find((item) => item.variantId === match.id)
      if (existing) {
        if (existing.quantity >= stock) {
          setBarcodeFeedback({ type: 'err', msg: `Stock máximo alcanzado: ${stock} ud.` })
          return
        }
        setDraftItems((prev) =>
          prev.map((item) =>
            item.variantId === match.id ? { ...item, quantity: item.quantity + 1 } : item,
          ),
        )
        setBarcodeFeedback({ type: 'ok', msg: `+1 ${match.products?.name ?? match.sku}` })
        return
      }

      if (stock <= 0) {
        setBarcodeFeedback({ type: 'err', msg: `Sin stock: ${match.products?.name ?? match.sku}` })
        return
      }

      const productName = match.products?.name ?? match.sku
      const parts = [productName, match.size, match.color].filter(Boolean)
      const description = parts.join(' - ')
      setDraftItems((prev) => {
        const emptyIdx = prev.findIndex(
          (item) => !item.variantId && !item.description.trim() && item.unitPrice === 0,
        )
        if (emptyIdx !== -1) {
          return prev.map((item, i) =>
            i === emptyIdx
              ? { ...item, description, unitPrice: Number(match.sale_price), costPrice: Number(match.cost_price), minSalePrice: match.suggested_price != null ? Number(match.suggested_price) : Number(match.sale_price), variantId: match.id }
              : item,
          )
        }
        return [
          ...prev,
          { id: createClientId(), description, quantity: 1, unitPrice: Number(match.sale_price), costPrice: Number(match.cost_price), minSalePrice: match.suggested_price != null ? Number(match.suggested_price) : Number(match.sale_price), variantId: match.id, discount: 0 },
        ]
      })
      setBarcodeFeedback({ type: 'ok', msg: `✓ ${productName} — ${formatCop(Number(match.sale_price))}` })
    } catch (error) {
      setBarcodeFeedback({
        type: 'err',
        msg: error instanceof Error
          ? `Error al consultar el inventario: ${error.message}`
          : 'Error al consultar el inventario.',
      })
    } finally {
      setIsBarcodeSearching(false)
      setBarcodeInput((current) =>
        current.trim().toUpperCase() === trimmed ? '' : current,
      )
    }
  }

  const cleanedItemsForValidation = draftItems
    .map((item) => ({
      description: item.description.trim(),
      quantity: Math.max(0, Number(item.quantity || 0)),
      unitPrice: Math.max(0, Number(item.unitPrice || 0)),
      discount: Math.max(0, Number(item.discount || 0)),
      variantId: item.variantId,
    }))
    .filter((item) => item.description && item.quantity > 0)

  const canSubmitInvoice =
    Boolean(user?.storeId && user.id) &&
    cleanedItemsForValidation.length > 0 &&
    discountTotal >= 0 &&
    discountTotal <= maxAllowedDiscount &&
    applyCreditAmount >= 0 &&
    applyCreditAmount <= maxCreditApplicable

  async function saveManualInvoice(): Promise<ManualInvoiceRow | null> {
    setFeedback(null)

    if (!user?.storeId || !user.id) {
      setFeedback('Usuario sin tienda activa.')
      return null
    }

    const cleanedItems = cleanedItemsForValidation

    if (cleanedItems.length === 0) {
      setFeedback('Agrega al menos un item con descripcion y cantidad valida.')
      return null
    }

    if (discountTotal < 0) {
      setFeedback('El descuento no puede ser negativo.')
      return null
    }

    if (discountTotal > maxAllowedDiscount) {
      setFeedback(`Descuento inválido. Máximo permitido: ${formatCop(maxAllowedDiscount)}.`)
      return null
    }

    const hasPinZoneDiscount = draftItems.some(item => {
      const freeMax = Math.max(0, (item.unitPrice - (item.minSalePrice ?? item.unitPrice)) * item.quantity)
      return item.discount > freeMax
    })
    if (hasPinZoneDiscount && !discountAuthorizedBy && !isAdminUser) {
      setFeedback('El descuento requiere autorización (PIN).')
      return null
    }

    if (applyCreditAmount > 0 && !customerPhone.trim()) {
      setFeedback('Para aplicar saldo a favor debes seleccionar un cliente con teléfono.')
      return null
    }

    if (applyCreditAmount > maxCreditApplicable) {
      setFeedback(`El saldo a aplicar supera el disponible (${formatCop(maxCreditApplicable)}).`)
      return null
    }

    if (paymentMethod === 'mixed') {
      const mixedSum = mixedFirstAmount + mixedSecondAmount
      if (Math.abs(mixedSum - totalDue) > 1) {
        setFeedback(`Los montos del pago mixto suman ${formatCop(mixedSum)} pero el total a pagar es ${formatCop(totalDue)}. Ajusta los montos.`)
        return null
      }
    }

    try {
      const result = await createMutation.mutateAsync({
        storeId: user.storeId,
        createdBy: user.id,
        customerName,
        customerPhone,
        discountTotal,
        applyCreditAmount,
        paymentMethod,
        paymentReference: paymentMethod === 'mixed'
          ? `${mixedFirstMethod}:${mixedFirstAmount}:${mixedSecondMethod}:${mixedSecondAmount}`
          : (allowsPaymentReference ? paymentReference : ''),
        items: cleanedItems,
      })

      const createdAt = new Date().toISOString()
      const invoiceRow: ManualInvoiceRow = {
        id: result.invoiceId,
        invoice_number: result.invoiceNumber,
        customer_name: customerName.trim() || null,
        customer_phone: customerPhone.trim() || null,
        subtotal,
        discount_total: discountTotal,
        credit_applied_total: applyCreditAmount,
        grand_total: total,
        payment_method: paymentMethod,
        payment_reference: paymentMethod === 'mixed'
          ? `${mixedFirstMethod}:${mixedFirstAmount}:${mixedSecondMethod}:${mixedSecondAmount}`
          : (allowsPaymentReference ? paymentReference.trim() || null : null),
        created_at: createdAt,
        manual_invoice_items: cleanedItems.map((item, index) => ({
          id: `${result.invoiceId}-${index}`,
          description: item.description,
          quantity: item.quantity,
          unit_price: item.unitPrice,
          line_total: item.quantity * item.unitPrice,
          discount_amount: item.discount,
        })),
      }

      setSelectedInvoice(invoiceRow)
      setFeedback(`Factura manual creada: ${result.invoiceNumber}`)
      setCustomerName('')
      setCustomerPhone('')
      setDiscountAuthorizedBy(null)
      setPaymentMethod('cash')
      setPaymentReference('')
      setApplyCreditAmount(0)
      setMixedFirstMethod('cash')
      setMixedFirstAmount(0)
      setMixedSecondMethod('addi')
      setMixedSecondAmount(0)
      setDraftItems([createDraftItem()])
      return invoiceRow
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'No se pudo crear la factura manual.')
      return null
    }
  }

  async function saveAndPrintManualInvoice() {
    const invoice = await saveManualInvoice()
    if (invoice) {
      setSelectedInvoice(invoice)
      setTimeout(() => {
        void handlePrint()
      }, 0)
    }
  }

  function selectAndReprint(invoice: ManualInvoiceRow) {
    setSelectedInvoice(invoice)
    // Espera un tick para asegurar que el nodo de impresion ya tenga la factura seleccionada.
    setTimeout(() => {
      void handlePrint()
    }, 0)
  }

  function openEditInvoiceModal(invoice: ManualInvoiceRow) {
    setInvoiceForEdit(invoice)
    setEditCustomerName(invoice.customer_name ?? '')
    setEditCustomerPhone(invoice.customer_phone ?? '')
    setEditPaymentMethod(invoice.payment_method)
    if (invoice.payment_method === 'mixed' && invoice.payment_reference) {
      const parts = invoice.payment_reference.split(':')
      if (parts.length === 4 && Number.isFinite(Number(parts[1])) && Number.isFinite(Number(parts[3]))) {
        setEditMixedFirstMethod(parts[0] as ManualPaymentMethod)
        setEditMixedFirstAmount(Number(parts[1]))
        setEditMixedSecondMethod(parts[2] as ManualPaymentMethod)
        setEditMixedSecondAmount(Number(parts[3]))
      } else {
        setEditMixedFirstMethod('cash')
        setEditMixedFirstAmount(0)
        setEditMixedSecondMethod('addi')
        setEditMixedSecondAmount(0)
      }
    }
    setEditPaymentReference(invoice.payment_reference ?? '')
  }

  function closeEditInvoiceModal() {
    setInvoiceForEdit(null)
    setEditCustomerName('')
    setEditCustomerPhone('')
    setEditPaymentMethod('cash')
    setEditPaymentReference('')
    setEditMixedFirstMethod('cash')
    setEditMixedFirstAmount(0)
    setEditMixedSecondMethod('addi')
    setEditMixedSecondAmount(0)
  }

  async function saveInvoiceHeaderEdit() {
    if (!invoiceForEdit || !user?.id) {
      return
    }

    if (editPaymentMethod === 'mixed') {
      const mixedSum = editMixedFirstAmount + editMixedSecondAmount
      const invoiceTotal = invoiceForEdit.grand_total
      if (Math.abs(mixedSum - invoiceTotal) > 1) {
        setFeedback(`Los montos del pago mixto suman ${formatCop(mixedSum)} pero el total de la factura es ${formatCop(invoiceTotal)}. Ajusta los montos.`)
        return
      }
    }

    try {
      await updateMutation.mutateAsync({
        invoiceId: invoiceForEdit.id,
        actorUserId: user.id,
        customerName: editCustomerName,
        customerPhone: editCustomerPhone,
        paymentMethod: editPaymentMethod,
        paymentReference: editPaymentMethod === 'mixed'
          ? `${editMixedFirstMethod}:${editMixedFirstAmount}:${editMixedSecondMethod}:${editMixedSecondAmount}`
          : (editAllowsPaymentReference ? editPaymentReference : ''),
      })

      setFeedback(`Factura ${invoiceForEdit.invoice_number} actualizada.`)
      closeEditInvoiceModal()
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'No se pudo editar la factura manual.')
    }
  }

  async function confirmDeleteInvoice() {
    if (!invoiceForDelete || !user?.id) {
      return
    }

    const deletingInvoice = invoiceForDelete

    try {
      await voidMutation.mutateAsync({
        invoiceId: deletingInvoice.id,
        actorUserId: user.id,
        reason: 'Anulada manualmente desde admin',
      })

      if (selectedInvoice?.id === deletingInvoice.id) {
        setSelectedInvoice(null)
      }

      setFeedback(`Factura ${deletingInvoice.invoice_number} eliminada.`)
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : 'No se pudo eliminar la factura manual.')
    } finally {
      setInvoiceForDelete(null)
    }
  }

  return (
    <section className="min-w-0 max-w-full grid gap-6 lg:grid-cols-[1.35fr_1fr]">
      <article className="min-w-0 max-w-full overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/80 p-3.5 sm:p-5">
        <h1 className="text-2xl font-semibold text-zinc-100">Facturacion manual provisional</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Modulo temporal sin afectar inventario. Retirable cuando el inventario este completo.
        </p>


        {isAdminUser ? (
          <>
            {/* Barra de control de fecha para KPIs y Cierre de caja */}
            <div className="mt-4 flex flex-col gap-3 rounded-xl border border-zinc-800 bg-zinc-950/80 p-3 sm:flex-row sm:items-center sm:justify-between sm:px-4 sm:py-3">
              <div>
                <p className="text-xs font-semibold text-zinc-200">Indicadores por fecha</p>
                <p className="text-[11px] text-zinc-400">
                  {isSelectedToday
                    ? 'Mostrando datos del día de hoy, mes actual y año en curso.'
                    : `Mostrando datos del día ${formattedSelectedDay}, mes de ${formattedSelectedMonth.toLowerCase()} y año ${selectedYear}.`}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-xs text-zinc-400">Fecha:</span>
                <input
                  type="date"
                  value={filterDate}
                  max={getTodayIsoDateColombia()}
                  onChange={(e) => { if (e.target.value) setFilterDate(e.target.value) }}
                  className="rounded-lg border border-zinc-700 bg-zinc-900 px-2.5 py-1 text-xs text-zinc-200 focus:border-amber-400 focus:outline-none min-w-[130px]"
                />
                {!isSelectedToday && (
                  <button
                    type="button"
                    onClick={() => setFilterDate(getTodayIsoDateColombia())}
                    className="rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 py-1 text-xs font-medium text-amber-300 hover:bg-amber-500/20 active:scale-95"
                  >
                    Hoy
                  </button>
                )}
              </div>
            </div>

            <div className="mt-3 grid gap-3 md:grid-cols-3">
              <article className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                <p className="text-xs text-zinc-500">
                  Facturas manuales del día {isSelectedToday ? '' : `(${formattedSelectedDay})`}
                </p>
                <p className="mt-1 text-lg font-semibold text-emerald-300">
                  {formatCop(manualKpisQuery.data?.dayTotal ?? 0)}
                </p>
                <p className="text-xs text-zinc-500">
                  Facturas: {manualKpisQuery.data?.dayCount ?? 0}
                </p>
              </article>
              <article className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                <p className="text-xs text-zinc-500">
                  Facturas manuales del mes ({formattedSelectedMonth})
                </p>
                <p className="mt-1 text-lg font-semibold text-amber-300">
                  {formatCop(manualKpisQuery.data?.monthTotal ?? 0)}
                </p>
                <p className="text-xs text-zinc-500">
                  Facturas: {manualKpisQuery.data?.monthCount ?? 0}
                </p>
              </article>
              <article className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                <p className="text-xs text-zinc-500">
                  Facturas manuales del año ({selectedYear})
                </p>
                <p className="mt-1 text-lg font-semibold text-sky-300">
                  {formatCop(manualKpisQuery.data?.yearTotal ?? 0)}
                </p>
                <p className="text-xs text-zinc-500">
                  Facturas: {manualKpisQuery.data?.yearCount ?? 0}
                </p>
              </article>
            </div>
            {/* KPIs separados */}
            <div className="mt-3 grid gap-3 md:grid-cols-3">
              <article className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                <p className="text-xs text-zinc-500">
                  Separados del día {isSelectedToday ? '' : `(${formattedSelectedDay})`}
                </p>
                <p className="mt-1 text-lg font-semibold text-emerald-300">
                  {formatCop(layawayKpisQuery.data?.dayTotal ?? 0)}
                </p>
                <p className="text-xs text-zinc-500">
                  Abonos: {layawayKpisQuery.data?.dayCount ?? 0}
                </p>
              </article>
              <article className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                <p className="text-xs text-zinc-500">
                  Separados del mes ({formattedSelectedMonth})
                </p>
                <p className="mt-1 text-lg font-semibold text-amber-300">
                  {formatCop(layawayKpisQuery.data?.monthTotal ?? 0)}
                </p>
                <p className="text-xs text-zinc-500">
                  Abonos: {layawayKpisQuery.data?.monthCount ?? 0}
                </p>
              </article>
              <article className="rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
                <p className="text-xs text-zinc-500">
                  Separados del año ({selectedYear})
                </p>
                <p className="mt-1 text-lg font-semibold text-sky-300">
                  {formatCop(layawayKpisQuery.data?.yearTotal ?? 0)}
                </p>
                <p className="text-xs text-zinc-500">
                  Activos: {layawayKpisQuery.data?.activeCount ?? 0}
                </p>
              </article>
            </div>
            {/* KPIs de cierre de caja por método de pago */}
            <div className="mt-4 min-w-0 max-w-full overflow-hidden rounded-xl border border-zinc-800 bg-zinc-950/60 p-3">
              <div className="mb-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="text-xs font-semibold text-zinc-400">Cierre de caja por método de pago</p>
                  <p className="text-[11px] text-zinc-600">Incluye facturas manuales y abonos de separados.</p>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-xs text-zinc-500">Día:</span>
                  <input
                    type="date"
                    value={filterDate}
                    max={getTodayIsoDateColombia()}
                    onChange={(e) => { if (e.target.value) setFilterDate(e.target.value) }}
                    className="rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-zinc-200 focus:border-amber-400 focus:outline-none min-w-[130px]"
                  />
                  {!isSelectedToday && (
                    <button
                      type="button"
                      onClick={() => setFilterDate(getTodayIsoDateColombia())}
                      className="rounded-md border border-zinc-700 px-2 py-1 text-xs text-zinc-400 hover:text-zinc-200 active:scale-95"
                    >
                      Hoy
                    </button>
                  )}
                </div>
              </div>
              {paymentKpisQuery.isLoading ? (
                <p className="text-xs text-zinc-500">Cargando cierre de caja...</p>
              ) : (
                <div className="ghost-scrollbar overflow-x-auto -mx-1 sm:mx-0">
                  <table className="w-full min-w-[340px] text-xs">
                    <thead>
                      <tr className="text-zinc-500">
                        <th className="px-2 py-1 text-left">Método</th>
                        <th className="px-2 py-1 text-right text-amber-300">
                          {formattedSelectedDay}
                        </th>
                        <th className="px-2 py-1 text-right">Mes ({formattedSelectedMonth})</th>
                        <th className="px-2 py-1 text-right">Año ({selectedYear})</th>
                      </tr>
                    </thead>
                    <tbody>
                      {(['cash','addi','credilondon','dataphone','bancolombia','daviplata','nequi','rapirecarga'] as const).map((method) => (
                        <tr key={method}>
                          <td className="px-2 py-1">{paymentLabel(method as ManualPaymentMethod)}</td>
                          <td className="px-2 py-1 text-right font-medium text-amber-200">{formatCop(paymentKpisQuery.data?.[method]?.day ?? 0)}</td>
                          <td className="px-2 py-1 text-right">{formatCop(paymentKpisQuery.data?.[method]?.month ?? 0)}</td>
                          <td className="px-2 py-1 text-right">{formatCop(paymentKpisQuery.data?.[method]?.year ?? 0)}</td>
                        </tr>
                      ))}
                      <tr className="border-t border-zinc-800/80">
                        <td className="px-2 py-1 font-medium text-amber-300">Excedente cobrado (cambios)</td>
                        <td className="px-2 py-1 text-right font-medium text-amber-200">
                          {formatCop(paymentKpisQuery.data?.exchangeOverageCollected?.day ?? 0)}
                        </td>
                        <td className="px-2 py-1 text-right text-amber-200/90">
                          {formatCop(paymentKpisQuery.data?.exchangeOverageCollected?.month ?? 0)}
                        </td>
                        <td className="px-2 py-1 text-right text-amber-200/90">
                          {formatCop(paymentKpisQuery.data?.exchangeOverageCollected?.year ?? 0)}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        ) : null}

        {isAdminUser && manualKpisQuery.isLoading ? (
          <p className="mt-2 text-xs text-zinc-500">Cargando KPI provisionales...</p>
        ) : null}

        {/* Barcode scanner — optional inventory lookup */}
        <div className="mt-5 rounded-xl border border-zinc-700 bg-zinc-950 px-4 py-3">
          <p className="mb-2 text-xs font-medium uppercase tracking-wider text-zinc-500">Buscar en inventario (opcional)</p>
          <div className="flex min-w-0 gap-2">
            <input
              ref={barcodeRef}
              type="text"
              value={barcodeInput}
              onChange={(e) => setBarcodeInput(e.target.value.toUpperCase())}
              onKeyDown={(e) => { if (e.key === 'Enter') { void addByBarcode(barcodeInput) } }}
              placeholder="Escanea o escribe código de barras…"
              autoComplete="off"
              className="flex-1 min-w-0 rounded-lg border border-zinc-800 bg-zinc-900 px-3 py-2 font-mono text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none"
            />
            <button
              type="button"
              onClick={() => void addByBarcode(barcodeInput)}
              disabled={!barcodeInput.trim() || isBarcodeSearching || !user?.storeId}
              aria-label={isBarcodeSearching ? 'Buscando código' : 'Buscar código'}
              className="shrink-0 rounded-lg bg-amber-400 px-4 py-2 text-sm font-semibold text-zinc-900 hover:bg-amber-300 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isBarcodeSearching ? '…' : '+'}
            </button>
          </div>
          {barcodeFeedback && (
            <p className={`mt-2 text-xs font-medium ${
              barcodeFeedback.type === 'ok' ? 'text-emerald-400' : 'text-rose-400'
            }`} role="status" aria-live="polite">
              {barcodeFeedback.msg}
            </p>
          )}
        </div>

        <div className="mt-3 space-y-2">
          {draftItems.map((item, index) => {
            const freeMax = Math.max(0, (item.unitPrice - (item.minSalePrice ?? item.unitPrice)) * item.quantity)
            const costMax = Math.max(0, (item.unitPrice - (item.costPrice ?? 0)) * item.quantity)
            const itemMaxDiscount = (discountAuthorizedBy || user?.role !== 'cashier' || !pinRequired) ? costMax : freeMax
            const lockedForPin = user?.role === 'cashier' && pinRequired && !discountAuthorizedBy && freeMax === 0
            return (
              <div
                key={item.id}
                className={`space-y-2 rounded-xl border p-3 ${
                  item.variantId
                    ? 'border-emerald-700/40 bg-emerald-950/20'
                    : 'border-zinc-800 bg-zinc-950/60'
                }`}
              >
                <div className="grid min-w-0 grid-cols-1 gap-2 sm:grid-cols-[minmax(0,1fr)_minmax(5rem,auto)] xl:grid-cols-[minmax(0,1.5fr)_90px_120px_auto]">
                  <input
                    value={item.description}
                    onChange={(event) => updateDraftItem(item.id, 'description', event.target.value)}
                    placeholder={`Descripcion item ${index + 1}`}
                    className="min-w-0 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                  <input
                    type="number"
                    inputMode="numeric"
                    min={1}
                    value={item.quantity}
                    onChange={(event) =>
                      updateDraftItem(
                        item.id,
                        'quantity',
                        Math.max(1, parseIntegerInput(event.target.value, 1)),
                      )
                    }
                    className="min-w-0 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                  {item.variantId ? (
                    <div className="flex min-w-0 w-full flex-col justify-center rounded-lg border border-zinc-800 bg-zinc-950/40 px-3 py-2">
                      <span className="text-[10px] leading-none text-zinc-500 select-none">precio fijo</span>
                      <span className="truncate text-sm font-semibold text-emerald-300 select-none">
                        {formatCopInput(item.unitPrice)}
                      </span>
                    </div>
                  ) : (
                    <input
                      type="text"
                      inputMode="numeric"
                      min={0}
                      value={item.unitPrice === 0 ? '' : formatCopInput(item.unitPrice)}
                      placeholder="Precio"
                      onChange={(event) =>
                        updateDraftItem(
                          item.id,
                          'unitPrice',
                          Math.max(0, parseCopIntegerInput(event.target.value, 0)),
                        )
                      }
                      className="min-w-0 w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                    />
                  )}
                  <button
                    type="button"
                    onClick={() => removeDraftItem(item.id)}
                    className="w-full whitespace-nowrap rounded-lg border border-rose-500/40 px-3 py-2 text-xs text-rose-300 sm:w-auto"
                  >
                    Quitar
                  </button>
                </div>
                <div className="flex min-w-0 flex-wrap items-center gap-2">
                  <span className="text-xs text-zinc-500 shrink-0">Dcto:</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={item.discount === 0 ? '' : formatCopInput(item.discount)}
                    placeholder="0"
                    readOnly={lockedForPin}
                    onClick={() => {
                      if (lockedForPin) {
                        setPinInput('')
                        setPinFeedback(null)
                        setPinModalOpen(true)
                      }
                    }}
                    onChange={(event) => {
                      const raw = parseCopIntegerInput(event.target.value, 0)
                      if (user?.role === 'cashier' && pinRequired && !discountAuthorizedBy && raw > freeMax) {
                        setPinInput('')
                        setPinFeedback(null)
                        setPinModalOpen(true)
                        return
                      }
                      updateDraftItem(item.id, 'discount', Math.min(raw, itemMaxDiscount))
                    }}
                    className="w-28 rounded-lg border border-zinc-700 bg-zinc-900 px-2 py-1 text-xs text-zinc-100 focus:border-amber-400 focus:outline-none read-only:cursor-pointer"
                  />
                  <span className="text-xs text-zinc-500">máx {formatCop(itemMaxDiscount)}</span>
                </div>
              </div>
            )
          })}
        </div>

        <div className="mt-3 flex gap-2">
          <button
            type="button"
            onClick={addDraftItem}
            className="rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-200"
          >
            Agregar item
          </button>
        </div>

        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <div className="space-y-1 md:col-span-2">
            <span className="text-xs text-zinc-400">Cliente (opcional)</span>
            <CustomerPicker
              storeId={user?.storeId ?? ''}
              name={customerName}
              phone={customerPhone}
              onSelect={(n, p) => { setCustomerName(n); setCustomerPhone(p) }}
            />
          </div>

          <label className="space-y-1">
            <span className="text-xs text-zinc-400">Metodo de pago</span>
            <select
              value={paymentMethod}
              onChange={(event) => setPaymentMethod(event.target.value as ManualPaymentMethod)}
              className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
            >
              <option value="cash">Efectivo</option>
              <option value="addi">Addi</option>
              <option value="credilondon">CREDILONDON</option>
              <option value="dataphone">Datáfono</option>
              <option value="bancolombia">Bancolombia</option>
              <option value="daviplata">Daviplata</option>
              <option value="nequi">Nequi</option>
              <option value="rapirecarga">Rapirecarga</option>
              <option value="mixed">Mixto</option>
            </select>
          </label>

          {paymentMethod === 'mixed' ? (
            <div className="space-y-2 rounded-xl border border-zinc-700 bg-zinc-950/80 p-3 md:col-span-2">
              <p className="text-xs font-semibold text-zinc-400">Desglose pago mixto</p>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-xs text-zinc-400">Pago 1 — método</span>
                  <select
                    value={mixedFirstMethod}
                    onChange={(event) => setMixedFirstMethod(event.target.value as ManualPaymentMethod)}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  >
                    <option value="cash">Efectivo</option>
                    <option value="addi">Addi</option>
                    <option value="credilondon">CREDILONDON</option>
                    <option value="dataphone">Datáfono</option>
                    <option value="bancolombia">Bancolombia</option>
                    <option value="daviplata">Daviplata</option>
                    <option value="nequi">Nequi</option>
                    <option value="rapirecarga">Rapirecarga</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-xs text-zinc-400">Pago 1 — monto</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={mixedFirstAmount === 0 ? '' : formatCopInput(mixedFirstAmount)}
                    placeholder="0"
                    onChange={(event) => setMixedFirstAmount(parseCopIntegerInput(event.target.value, 0))}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </label>
              </div>
              <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                <label className="space-y-1">
                  <span className="text-xs text-zinc-400">Pago 2 — método</span>
                  <select
                    value={mixedSecondMethod}
                    onChange={(event) => setMixedSecondMethod(event.target.value as ManualPaymentMethod)}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  >
                    <option value="cash">Efectivo</option>
                    <option value="addi">Addi</option>
                    <option value="credilondon">CREDILONDON</option>
                    <option value="dataphone">Datáfono</option>
                    <option value="bancolombia">Bancolombia</option>
                    <option value="daviplata">Daviplata</option>
                    <option value="nequi">Nequi</option>
                    <option value="rapirecarga">Rapirecarga</option>
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="text-xs text-zinc-400">Pago 2 — monto</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={mixedSecondAmount === 0 ? '' : formatCopInput(mixedSecondAmount)}
                    placeholder="0"
                    onChange={(event) => setMixedSecondAmount(parseCopIntegerInput(event.target.value, 0))}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </label>
              </div>
            </div>
          ) : null}

          {allowsPaymentReference ? (
            <label className="space-y-1 md:col-span-2">
              <span className="text-xs text-zinc-400">Referencia pago (opcional)</span>
              <input
                value={paymentReference}
                onChange={(event) => setPaymentReference(event.target.value)}
                placeholder="Transferencia o datafono"
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
              />
            </label>
          ) : null}
        </div>

        <div className="mt-5 rounded-xl border border-zinc-800 bg-zinc-950/60 p-3 text-sm text-zinc-200">
          <div className="flex justify-between">
            <span>Subtotal</span>
            <span>{formatCop(subtotal)}</span>
          </div>
          <div className="mt-1 flex justify-between">
            <span>Descuento</span>
            <span>{formatCop(discountTotal)}</span>
          </div>
          <div className="mt-2 flex justify-between text-base font-semibold text-zinc-100">
            <span>Total</span>
            <span>{formatCop(total)}</span>
          </div>
          {customerPhone.trim() ? (
            <>
              <div className="mt-2 border-t border-zinc-800 pt-2">
                <div className="flex items-center justify-between text-xs text-zinc-400">
                  <span>Saldo a favor disponible</span>
                  <span>
                    {customerCreditBalanceQuery.isFetching
                      ? 'Consultando...'
                      : formatCop(customerCreditBalance)}
                  </span>
                </div>
                <label className="mt-2 flex items-center justify-between gap-2">
                  <span className="text-xs text-zinc-400">Aplicar a esta factura</span>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={applyCreditAmount === 0 ? '' : formatCopInput(applyCreditAmount)}
                    placeholder="0"
                    onChange={(event) =>
                      setApplyCreditAmount(
                        Math.min(
                          maxCreditApplicable,
                          Math.max(0, parseCopIntegerInput(event.target.value, 0)),
                        ),
                      )
                    }
                    className="w-36 rounded-lg border border-zinc-800 bg-zinc-950 px-2 py-1 text-right text-xs"
                  />
                </label>
              </div>
              <div className="mt-2 flex justify-between border-t border-zinc-800 pt-2 text-base font-semibold text-amber-200">
                <span>Total a pagar</span>
                <span>{formatCop(totalDue)}</span>
              </div>
            </>
          ) : null}
        </div>

        {feedback ? <p className="mt-3 text-sm text-amber-300">{feedback}</p> : null}

        <div className="mt-4">
          <button
            type="button"
            onClick={() => {
              void saveAndPrintManualInvoice()
            }}
            disabled={createMutation.isPending || !canSubmitInvoice}
            className="w-full rounded-xl bg-amber-400 px-4 py-3 text-sm font-semibold text-zinc-900 disabled:cursor-not-allowed disabled:opacity-70"
          >
            {createMutation.isPending ? 'Guardando...' : 'Guardar e imprimir ticket'}
          </button>
        </div>
      </article>

      <article className="min-w-0 max-w-full overflow-hidden rounded-2xl border border-zinc-800 bg-zinc-900/80 p-3.5 sm:p-5">
        <h2 className="text-lg font-semibold text-zinc-100">Ultimas facturas manuales</h2>
        <p className="mt-1 text-xs text-zinc-500">Temporal para operacion mientras migra inventario</p>

        <div className="mt-3">
          <input
            type="text"
            placeholder="Buscar por # factura, nombre o celular…"
            value={invoiceSearch}
            onChange={(e) => setInvoiceSearch(e.target.value)}
            className="w-full rounded-lg border border-zinc-700 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-500 focus:border-amber-400 focus:outline-none"
          />
        </div>

        <ul className="ghost-scrollbar mt-3 max-h-140 space-y-2 overflow-y-auto pr-1">
          {((invoicesQuery.data as ManualInvoiceRow[] | undefined) ?? [])
            .filter((invoice: ManualInvoiceRow) => {
              if (!invoiceSearch.trim()) return true
              const q = invoiceSearch.trim().toLowerCase()
              return (
                invoice.invoice_number.toLowerCase().includes(q) ||
                (invoice.customer_name ?? '').toLowerCase().includes(q) ||
                (invoice.customer_phone ?? '').toLowerCase().includes(q)
              )
            })
            .map((invoice: ManualInvoiceRow) => (
            <li key={invoice.id} className="rounded-lg border border-zinc-800 bg-zinc-950/60 px-3 py-2">
              <div className="flex items-center justify-between gap-2">
                <div className="min-w-0 flex-1">
                  <p className="break-all text-sm font-semibold text-zinc-200">{invoice.invoice_number}</p>
                  <p className="break-words text-xs text-zinc-500">
                    {formatDateTimeColombia(invoice.created_at)} ·{' '}
                    {invoice.customer_name ?? 'Cliente general'}
                    {invoice.customer_phone ? ` · ${invoice.customer_phone}` : ''}
                  </p>
                </div>
                <p className="shrink-0 text-sm font-semibold text-emerald-300">{formatCop(invoice.grand_total)}</p>
              </div>

              <p className="mt-1 text-xs text-zinc-400">
                {paymentLabel(invoice.payment_method)}
                {invoice.payment_reference ? ` · Ref ${invoice.payment_reference}` : ''}
              </p>

              <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-zinc-800/60 pt-2">
                <button
                  type="button"
                  onClick={() => selectAndReprint(invoice)}
                  className="inline-flex h-7 items-center gap-1.5 rounded-lg border border-amber-500/40 bg-amber-500/10 px-2.5 text-xs font-medium text-amber-300 transition-colors hover:border-amber-500/70 hover:bg-amber-500/20 active:scale-95"
                >
                  <Printer size={13} className="shrink-0" />
                  <span>Reimprimir</span>
                </button>
                {isAdminUser ? (
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => openEditInvoiceModal(invoice)}
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-sky-500/30 bg-sky-500/10 px-2.5 text-xs font-medium text-sky-300 transition-colors hover:border-sky-500/60 hover:bg-sky-500/20 active:scale-95"
                      title="Editar factura"
                    >
                      <Edit2 size={12} className="shrink-0" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setInvoiceForDelete(invoice)}
                      className="inline-flex h-7 items-center gap-1 rounded-lg border border-rose-500/30 bg-rose-500/10 px-2.5 text-xs font-medium text-rose-300 transition-colors hover:border-rose-500/60 hover:bg-rose-500/20 active:scale-95"
                      title="Eliminar factura"
                    >
                      <Trash2 size={12} className="shrink-0" />
                      <span>Eliminar</span>
                    </button>
                  </div>
                ) : null}
              </div>
            </li>
          ))}
        </ul>
      </article>

      <ManualInvoiceReceipt invoice={selectedInvoice} receiptRef={receiptRef} />

      {pinModalOpen ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 py-8">
          <div className="w-full max-w-sm rounded-2xl border border-zinc-700 bg-zinc-900 p-5">
            <h3 className="text-lg font-semibold text-zinc-100">Autorizar descuento</h3>
            <p className="mt-2 text-sm text-zinc-400">
              Ingresa la clave de descuento configurada por el administrador.
            </p>
            <label className="mt-4 block space-y-1">
              <span className="text-xs text-zinc-400">Clave de descuento</span>
              <input
                type="password"
                inputMode="numeric"
                pattern="[0-9]*"
                maxLength={8}
                autoComplete="new-password"
                value={pinInput}
                onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))}
                placeholder="mínimo 4 dígitos"
                autoFocus
                className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm text-zinc-100 placeholder:text-zinc-600 focus:border-amber-400 focus:outline-none"
              />
            </label>
            {pinFeedback ? (
              <p className="mt-3 text-sm text-rose-400">{pinFeedback}</p>
            ) : null}
            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => { setPinModalOpen(false); setPinInput(''); setPinFeedback(null) }}
                className="rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={isPinValidating || pinInput.length < 4}
                onClick={async () => {
                  if (!user?.storeId) return
                  setIsPinValidating(true)
                  setPinFeedback(null)
                  try {
                    const valid = await validateDiscountPin(user.storeId, pinInput)
                    if (!valid) { setPinFeedback('Clave incorrecta.'); return }
                    setDiscountAuthorizedBy('PIN')
                    setPinInput('')
                    setPinModalOpen(false)
                  } catch {
                    setPinFeedback('Error al validar la clave.')
                  } finally {
                    setIsPinValidating(false)
                  }
                }}
                className="rounded-lg bg-amber-400 px-3 py-2 text-sm font-semibold text-zinc-900 disabled:opacity-70"
              >
                {isPinValidating ? 'Validando...' : 'Autorizar'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {invoiceForEdit ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 py-8">
          <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-zinc-900 p-5">
            <h3 className="text-lg font-semibold text-zinc-100">Editar factura manual</h3>
            <p className="mt-2 text-sm text-zinc-400">Factura {invoiceForEdit.invoice_number}</p>

            <div className="mt-4 grid gap-3">
              <label className="space-y-1">
                <span className="text-xs text-zinc-400">Cliente</span>
                <input
                  value={editCustomerName}
                  onChange={(event) => setEditCustomerName(event.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                />
              </label>

              <label className="space-y-1">
                <span className="text-xs text-zinc-400">Telefono cliente</span>
                <input
                  type="tel"
                  value={editCustomerPhone}
                  onChange={(event) => setEditCustomerPhone(event.target.value)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                />
              </label>

              <label className="space-y-1">
                <span className="text-xs text-zinc-400">Metodo de pago</span>
                <select
                  value={editPaymentMethod}
                  onChange={(event) => setEditPaymentMethod(event.target.value as ManualPaymentMethod)}
                  className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                >
                  <option value="cash">Efectivo</option>
                  <option value="addi">Addi</option>
                  <option value="credilondon">CREDILONDON</option>
                  <option value="dataphone">Datáfono</option>
                  <option value="bancolombia">Bancolombia</option>
                  <option value="daviplata">Daviplata</option>
                  <option value="nequi">Nequi</option>
                  <option value="rapirecarga">Rapirecarga</option>
                  <option value="mixed">Mixto</option>
                </select>
              </label>

              {editPaymentMethod === 'mixed' ? (
                <div className="space-y-2 rounded-xl border border-zinc-700 bg-zinc-950/80 p-3">
                  <p className="text-xs font-semibold text-zinc-400">Desglose pago mixto</p>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <label className="space-y-1">
                      <span className="text-xs text-zinc-400">Pago 1 — método</span>
                      <select
                        value={editMixedFirstMethod}
                        onChange={(event) => setEditMixedFirstMethod(event.target.value as ManualPaymentMethod)}
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                      >
                        <option value="cash">Efectivo</option>
                        <option value="addi">Addi</option>
                        <option value="credilondon">CREDILONDON</option>
                        <option value="dataphone">Datáfono</option>
                        <option value="bancolombia">Bancolombia</option>
                        <option value="daviplata">Daviplata</option>
                        <option value="nequi">Nequi</option>
                        <option value="rapirecarga">Rapirecarga</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs text-zinc-400">Pago 1 — monto</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={editMixedFirstAmount === 0 ? '' : formatCopInput(editMixedFirstAmount)}
                        placeholder="0"
                        onChange={(event) => setEditMixedFirstAmount(parseCopIntegerInput(event.target.value, 0))}
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                      />
                    </label>
                  </div>
                  <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <label className="space-y-1">
                      <span className="text-xs text-zinc-400">Pago 2 — método</span>
                      <select
                        value={editMixedSecondMethod}
                        onChange={(event) => setEditMixedSecondMethod(event.target.value as ManualPaymentMethod)}
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                      >
                        <option value="cash">Efectivo</option>
                        <option value="addi">Addi</option>
                        <option value="credilondon">CREDILONDON</option>
                        <option value="dataphone">Datáfono</option>
                        <option value="bancolombia">Bancolombia</option>
                        <option value="daviplata">Daviplata</option>
                        <option value="nequi">Nequi</option>
                        <option value="rapirecarga">Rapirecarga</option>
                      </select>
                    </label>
                    <label className="space-y-1">
                      <span className="text-xs text-zinc-400">Pago 2 — monto</span>
                      <input
                        type="text"
                        inputMode="numeric"
                        value={editMixedSecondAmount === 0 ? '' : formatCopInput(editMixedSecondAmount)}
                        placeholder="0"
                        onChange={(event) => setEditMixedSecondAmount(parseCopIntegerInput(event.target.value, 0))}
                        className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                      />
                    </label>
                  </div>
                </div>
              ) : null}

              {editAllowsPaymentReference ? (
                <label className="space-y-1">
                  <span className="text-xs text-zinc-400">Referencia pago (opcional)</span>
                  <input
                    value={editPaymentReference}
                    onChange={(event) => setEditPaymentReference(event.target.value)}
                    className="w-full rounded-lg border border-zinc-800 bg-zinc-950 px-3 py-2 text-sm"
                  />
                </label>
              ) : null}
            </div>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={closeEditInvoiceModal}
                className="rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  void saveInvoiceHeaderEdit()
                }}
                disabled={updateMutation.isPending}
                className="rounded-lg bg-amber-400 px-3 py-2 text-sm font-semibold text-zinc-900 disabled:opacity-70"
              >
                {updateMutation.isPending ? 'Guardando...' : 'Guardar cambios'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

      {invoiceForDelete ? (
        <div className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/70 p-4 py-8">
          <div className="w-full max-w-md rounded-2xl border border-zinc-700 bg-zinc-900 p-5">
            <h3 className="text-lg font-semibold text-zinc-100">Eliminar factura manual</h3>
            <p className="mt-2 text-sm text-zinc-400">
              Seguro que deseas eliminar la factura {invoiceForDelete.invoice_number}? Esta accion la
              deja en cero y no afecta inventario.
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setInvoiceForDelete(null)}
                className="rounded-lg border border-zinc-700 px-3 py-2 text-sm text-zinc-200"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  void confirmDeleteInvoice()
                }}
                disabled={voidMutation.isPending}
                className="rounded-lg bg-rose-500 px-3 py-2 text-sm font-semibold text-white disabled:opacity-70"
              >
                {voidMutation.isPending ? 'Eliminando...' : 'Si, eliminar'}
              </button>
            </div>
          </div>
        </div>
      ) : null}

    </section>
  )
}
