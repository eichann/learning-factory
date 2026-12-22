import PDFKit
import AppKit
guard let pdf = PDFDocument(url: URL(fileURLWithPath: CommandLine.arguments[1])) else { exit(2) }
if pdf.isEncrypted { exit(3) }
if pdf.pageCount == 0 { exit(2) }
if CommandLine.arguments.count == 2 { print(pdf.pageCount); exit(0) }
guard let n = Int(CommandLine.arguments[2]), n > 0, n <= pdf.pageCount, let page = pdf.page(at: n-1) else { exit(2) }
let image = page.thumbnail(of: NSSize(width: 1500, height: 1500), for: .cropBox)
guard let tiff = image.tiffRepresentation, let bitmap = NSBitmapImageRep(data:tiff),
let bytes = bitmap.representation(using:.jpeg, properties:[.compressionFactor:0.9]) else {exit(2)}
FileHandle.standardOutput.write(bytes)
