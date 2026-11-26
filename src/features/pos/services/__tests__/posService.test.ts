import { beforeEach, describe, expect, it, vi } from 'vitest'

const { fromMock } = vi.hoisted(() => ({ fromMock: vi.fn() }))

vi.mock('../../../../integrations/supabase/client/supabaseClient', () => ({
  supabase: { from: fromMock },
}))

import { findPosVariantByCode } from '../posService'

function makeLookupQuery(result: { data: unknown; error: { message: string } | null }) {
  const query = {
    select: vi.fn(),
    eq: vi.fn(),
    ilike: vi.fn(),
    order: vi.fn(),
    limit: vi.fn(),
    maybeSingle: vi.fn().mockResolvedValue(result),
  }
  query.select.mockReturnValue(query)
  query.eq.mockReturnValue(query)
  query.ilike.mockReturnValue(query)
  query.order.mockReturnValue(query)
  query.limit.mockReturnValue(query)
  return query
}

describe('findPosVariantByCode', () => {
  beforeEach(() => {
    fromMock.mockReset()
  })

  it('busca el código sin distinguir mayúsculas y escapa comodines', async () => {
    const variant = { id: 'variant-1', sku: 'ABC%_123' }
    const barcodeQuery = makeLookupQuery({ data: variant, error: null })
    const skuQuery = makeLookupQuery({ data: null, error: null })
    fromMock.mockReturnValueOnce(barcodeQuery).mockReturnValueOnce(skuQuery)

    await expect(findPosVariantByCode('store-1', 'abc%_123')).resolves.toEqual(variant)

    expect(barcodeQuery.eq).toHaveBeenCalledWith('store_id', 'store-1')
    expect(barcodeQuery.eq).toHaveBeenCalledWith('is_active', true)
    expect(barcodeQuery.ilike).toHaveBeenCalledWith('barcode', 'abc\\%\\_123')
    expect(skuQuery.ilike).toHaveBeenCalledWith('sku', 'abc\\%\\_123')
  })

  it('devuelve null si el código no existe', async () => {
    fromMock
      .mockReturnValueOnce(makeLookupQuery({ data: null, error: null }))
      .mockReturnValueOnce(makeLookupQuery({ data: null, error: null }))

    await expect(findPosVariantByCode('store-1', 'MISSING')).resolves.toBeNull()
  })

  it('propaga errores de la consulta en vez de tratarlos como códigos inexistentes', async () => {
    fromMock
      .mockReturnValueOnce(makeLookupQuery({ data: null, error: { message: 'database unavailable' } }))
      .mockReturnValueOnce(makeLookupQuery({ data: null, error: null }))

    await expect(findPosVariantByCode('store-1', 'ABC123')).rejects.toThrow('database unavailable')
  })
})
