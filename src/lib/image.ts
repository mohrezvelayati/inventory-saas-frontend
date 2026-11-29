export function createImagePreviewUrl(file: File) {
  if (!file.type || !file.type.startsWith('image/')) return ''

  const previewUrl = URL.createObjectURL(file)
  if (previewUrl.startsWith('blob:')) return previewUrl

  URL.revokeObjectURL(previewUrl)
  return ''
}
