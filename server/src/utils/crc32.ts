const CRC32_POLYNOMIAL = 0xedb88320;
const TABLE = new Uint32Array(256 * 8);

for (let i = 0; i < 256; i++) {
	let crc = i;
	for (let bit = 0; bit < 8; bit++) {
		crc = (crc & 1) === 1 ? (crc >>> 1) ^ CRC32_POLYNOMIAL : crc >>> 1;
	}
	TABLE[i] = crc >>> 0;
}

for (let slice = 1; slice < 8; slice++) {
	const offset = slice * 256;
	const previous = offset - 256;
	for (let i = 0; i < 256; i++) {
		const crc = TABLE[previous + i];
		TABLE[offset + i] = TABLE[crc & 0xff] ^ (crc >>> 8);
	}
}

export function crc32(data: Uint8Array): number {
	const length = data.length;
	let crc = 0xffffffff;
	let i = 0;

	for (; i + 8 <= length; i += 8) {
		const word =
			(crc ^
				(data[i] |
					(data[i + 1] << 8) |
					(data[i + 2] << 16) |
					(data[i + 3] << 24))) >>>
			0;

		crc =
			TABLE[7 * 256 + (word & 0xff)] ^
			TABLE[6 * 256 + ((word >>> 8) & 0xff)] ^
			TABLE[5 * 256 + ((word >>> 16) & 0xff)] ^
			TABLE[4 * 256 + (word >>> 24)] ^
			TABLE[3 * 256 + data[i + 4]] ^
			TABLE[2 * 256 + data[i + 5]] ^
			TABLE[1 * 256 + data[i + 6]] ^
			TABLE[data[i + 7]];
	}

	for (; i < length; i++) {
		crc = TABLE[(crc ^ data[i]) & 0xff] ^ (crc >>> 8);
	}

	return (crc ^ 0xffffffff) >>> 0;
}
