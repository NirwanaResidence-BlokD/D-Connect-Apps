import { z } from 'zod'
import { HOUSE_STATUSES, statusNeedsHousehold } from './types'

const optionalPhone = z
  .string()
  .trim()
  .max(24, 'Nomor maksimal 24 karakter.')
  .refine(
    (value) => !value || /^(?:\+?62|0)[0-9\s-]{7,18}$/.test(value),
    'Gunakan nomor Indonesia yang valid, misalnya 0812... atau +62812...',
  )

export const residentFormSchema = z
  .object({
    houseNumber: z
      .string()
      .trim()
      .transform((value) => value.toUpperCase().replace(/\s+/g, ''))
      .pipe(z.string().regex(/^D[1-9][0-9]*$/, 'Format nomor rumah harus D1, D2, D3, dan seterusnya.')),
    status: z.enum(HOUSE_STATUSES),
    participatesWasteFee: z.boolean(),
    headName: z.string().trim().max(120, 'Nama maksimal 120 karakter.'),
    whatsapp: optionalPhone,
    emergencyContact: optionalPhone,
    spouseCount: z.coerce.number().int().min(0).max(20),
    spouseName: z.string().trim().max(120, 'Nama pasangan maksimal 120 karakter.'),
    childrenCount: z.coerce.number().int().min(0).max(30),
    familyNotes: z.string().trim().max(500, 'Catatan keluarga maksimal 500 karakter.'),
    activeFrom: z.string().refine((value) => !Number.isNaN(Date.parse(`${value}T00:00:00`)), 'Tanggal mulai wajib diisi.'),
    recordAsReplacement: z.boolean(),
  })
  .superRefine((value, context) => {
    if (statusNeedsHousehold(value.status) && !value.headName) {
      context.addIssue({
        code: 'custom',
        path: ['headName'],
        message: 'Nama kepala keluarga wajib untuk rumah yang dihuni atau disewakan.',
      })
    }

    if (value.spouseCount === 0 && value.spouseName) {
      context.addIssue({
        code: 'custom',
        path: ['spouseCount'],
        message: 'Isi jumlah pasangan jika nama pasangan dicatat.',
      })
    }
  })

export type ResidentFormInput = z.input<typeof residentFormSchema>

