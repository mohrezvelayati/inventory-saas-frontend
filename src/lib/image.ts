const API_BASE_URL = import.meta.env.VITE_API_BASE_URL ?? '/api/v1'

export function createImagePreviewUrl(file: File) {
  if (!file.type || !file.type.startsWith('image/')) return ''

  const previewUrl = URL.createObjectURL(file)
  if (previewUrl.startsWith('blob:')) return previewUrl

  URL.revokeObjectURL(previewUrl)
  return ''
}

export function resolveImageUrl(image: string | null, apiBaseUrl = API_BASE_URL) {
  if (!image) return null
  if (image.startsWith('blob:')) return image

  try {
    const absoluteUrl = new URL(image)
    return absoluteUrl.protocol === 'http:' || absoluteUrl.protocol === 'https:' ? absoluteUrl.toString() : null
  } catch {
    if (!image.startsWith('/media/')) return null
  }

  try {
    const apiUrl = new URL(apiBaseUrl)
    return new URL(image, apiUrl.origin).toString()
  } catch {
    // In local development Vite proxies /media to Django.
    return image
  }
}
