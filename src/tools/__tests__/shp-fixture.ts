/** A polyline shapefile (its main file and its dBase table) of one line a record, its code in the one field `field`. */
export const shpOf = (
  field: string,
  records: ReadonlyArray<{
    readonly code: string
    readonly line: ReadonlyArray<ReadonlyArray<number>>
  }>,
): { readonly shp: Buffer; readonly dbf: Buffer } => {
  const shapes = records.map(({ line }, k) => {
    const content = Buffer.alloc(44 + 4 + 16 * line.length),
      xs = line.map((p) => p[0]!),
      ys = line.map((p) => p[1]!)
    content.writeInt32LE(3, 0)
    ;[Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)].forEach((v, i) =>
      content.writeDoubleLE(v, 4 + 8 * i),
    )
    content.writeInt32LE(1, 36)
    content.writeInt32LE(line.length, 40)
    content.writeInt32LE(0, 44)
    line.forEach((p, i) => {
      content.writeDoubleLE(p[0]!, 48 + 16 * i)
      content.writeDoubleLE(p[1]!, 56 + 16 * i)
    })
    const head = Buffer.alloc(8)
    head.writeInt32BE(k + 1, 0)
    head.writeInt32BE(content.length / 2, 4)
    return Buffer.concat([head, content])
  })
  const WIDTH = 4,
    header = Buffer.alloc(32 + 32 + 1)
  header.writeUInt32LE(records.length, 4)
  header.writeUInt16LE(header.length, 8)
  header.writeUInt16LE(1 + WIDTH, 10)
  header.write(field, 32, "latin1")
  header.write("C", 32 + 11, "latin1")
  header[32 + 16] = WIDTH
  header[64] = 0x0d
  return {
    shp: Buffer.concat([Buffer.alloc(100), ...shapes]),
    dbf: Buffer.concat([
      header,
      ...records.map(({ code }) => Buffer.from(` ${code.padEnd(WIDTH)}`, "latin1")),
    ]),
  }
}
