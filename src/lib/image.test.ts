import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createImagePreviewUrl, resolveImageUrl } from './image'

describe('createImagePreviewUrl', () => {
  beforeEach(() => {
    Object.defineProperty(URL, 'createObjectURL', { configurable: true, value: vi.fn() })
    Object.defineProperty(URL, 'revokeObjectURL', { configurable: true, value: vi.fn() })
  })

  it('returns browser-generated blob URLs', () => {
    vi.mocked(URL.createObjectURL).mockReturnValue('blob:safe-preview')

    expect(createImagePreviewUrl(new File(['image'], 'shoe.png', { type: 'image/png' }))).toBe('blob:safe-preview')
    expect(URL.revokeObjectURL).not.toHaveBeenCalled()
  })

  it('rejects and revokes unexpected URL schemes', () => {
    vi.mocked(URL.createObjectURL).mockReturnValue('javascript:alert(1)')

    expect(createImagePreviewUrl(new File(['image'], 'shoe.png', { type: 'image/png' }))).toBe('')
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('javascript:alert(1)')
  })
})

describe('resolveImageUrl', () => {
  it('keeps absolute backend image URLs', () => {
    expect(resolveImageUrl('https://api.example.com/media/products/shoe.png')).toBe('https://api.example.com/media/products/shoe.png')
  })

  it('connects /media paths to the configured backend origin', () => {
    expect(resolveImageUrl('/media/products/shoe.png', 'https://api.example.com/api/v1')).toBe('https://api.example.com/media/products/shoe.png')
  })

  it('keeps local /media paths for the Vite proxy and rejects unsafe schemes', () => {
    expect(resolveImageUrl('/media/products/shoe.png', '/api/v1')).toBe('/media/products/shoe.png')
    expect(resolveImageUrl('javascript:alert(1)', 'https://api.example.com/api/v1')).toBeNull()
  })
})
