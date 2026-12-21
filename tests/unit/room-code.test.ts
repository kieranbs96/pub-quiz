import { expect, test } from 'vitest'
import { parseRoomCode } from '../../src/room-code'

test.each(['012345', '012 345', '  012\u00a0345 '])('preserves the leading zero in %s', (raw) => {
  expect(parseRoomCode(raw)).toBe('012345')
})

test.each(['', '12345', '1234567', '1x23456', '-123456', '12.3456', '123456\n789', null, 123456])(
  'rejects invalid input %s without truncating',
  (raw) => {
    expect(parseRoomCode(raw)).toBeNull()
  },
)
