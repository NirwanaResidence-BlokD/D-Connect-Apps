import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'
import type { Receipt } from './receipt'

export async function receiptPdf(item: Receipt, png: ArrayBuffer, demo: boolean) {
  const doc = await PDFDocument.create()
  doc.setTitle('Bukti pembayaran kas '+item.ref)
  const page = doc.addPage([595, 600])
  const logo = await doc.embedPng(png)
  const regular = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  const ink = rgb(.07,.22,.18)
  const green = rgb(.02,.36,.23)
  const muted = rgb(.31,.42,.39)
  const pale = rgb(.91,.96,.93)
  function text(value:string,x:number,y:number,size=11,strong=false,color=ink,right=false) {
    const font = strong ? bold : regular
    const label = value.replace(/\s/g,' ')
    page.drawText(label,{x:right ? x-font.widthOfTextAtSize(label,size) : x,y,size,font,color})
  }
  function line(y:number) {
    page.drawLine({start:{x:40,y},end:{x:555,y},thickness:.7,color:rgb(.82,.89,.86)})
  }
  page.drawImage(logo,{x:40,y:519,width:44,height:44})
  text('D-Connect',92,543,19,true,green)
  text('Nirwana Residence · Blok D',92,526,10,false,muted)
  text('INVOICE',555,544,16,true,muted,true)
  text(item.ref,555,526,10,true,ink,true)
  line(498)
  page.drawRectangle({x:40,y:448,width:66,height:23,color:pale})
  text('LUNAS',54,455,10,true,green)
  text('Bukti pembayaran kas',40,410,25,true)
  text('Terima kasih sudah membayar iuran kas warga Blok D.',40,385,12,false,muted)
  text('Pembayaran Anda telah diterima oleh pengurus Blok D.',40,367,12,false,muted)
  for(const [x,label,value] of [[40,'Rumah',item.house],[187,'Tanggal pembayaran',item.paid],[455,'Metode',item.method]] as const){
    text(label,x,323,10,false,muted)
    text(value,x,304,12,true)
  }
  page.drawRectangle({x:40,y:241,width:515,height:36,color:pale})
  text('Keterangan',54,255,10,true,green)
  text('Jumlah',541,255,10,true,green,true)
  text('Iuran Kas Warga',54,213,12,true)
  text(item.period,54,195,11,false,muted)
  text(item.amount,541,206,12,true,ink,true)
  line(173)
  text('Total dibayar',54,136,12,true,green)
  text(item.amount,541,134,19,true,green,true)
  line(91)
  text('Pengurus Blok D',40,62,11,true)
  text(demo ? 'Contoh lokal · Bukan bukti transaksi nyata' : 'Bukti elektronik · Simpan untuk arsip Anda',555,62,10,false,muted,true)
  return new File([new Uint8Array(await doc.save())],item.ref+'.pdf',{type:'application/pdf'})
}
