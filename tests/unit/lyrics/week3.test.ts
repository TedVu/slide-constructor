/**
 * Week 3 of Advent (2026-12-11): four PDFs the user attached, kept in the repo root and never
 * committed. Expected lyrics were read off the printed sheet music.
 */
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { extractSong, type Song } from '../../../src/lib/lyrics'

const root = join(import.meta.dirname, '..', '..', '..')
const pdf = (name: string): string => join(root, name)

const texts = (song: Song): string[] =>
  song.sections.map((s) => `${s.kind === 'chorus' ? 'ĐK' : s.number}: ${s.text}`)

const cases: Array<{ file: string; title: string; author: string; sections: string[] }> = [
  {
    file: '1 vuilen.pdf',
    title: 'Vui Lên',
    author: 'Mi Trầm',
    sections: [
      'ĐK: Vui lên! Nào vui lên! Nào vui lên! Vì Chúa sắp đến đây rồi, loan báo niềm vui cứu đời.\n' +
        'Vui lên! Nào vui lên! Nào vui lên! Vì Chúa sắp đến đây rồi, ta hãy mừng vui trong Chúa Trời.',
      '1: Nào ta vui lên vì Chúa đến ở giữa dân Người.\nLoan báo niềm vui cho thế nhân thôi hận thù.\n' +
        'Nào ta vui lên vì Chúa đến cứu thoát muôn người.\nBan xuống niềm vui tô ngày mai thêm đẹp tươi.',
      '2: Nào ta vui lên vì Chúa đến dẫn lối đưa đường.\nTheo bước Người đi bao khó nguy ta coi thường.\n' +
        'Nào ta vui lên vì Chúa đến thắp sáng gian trần.\nNung nấu đời ta hương tình yêu luôn nồng thắm.',
      '3: Nào ta vui lên vì Chúa đến nối kết con người.\nƠn phúc Người ban ta sống vui trong cuộc đời.\n' +
        'Nào ta vui lên vì Chúa hứa sẽ thưởng thiên đàng.\nMen muối trần gian mong đời ta luôn bừng sáng.',
    ],
  },
  {
    file: '2 ledangmuavong-dch.pdf',
    title: 'Lễ Dâng Mùa Vọng',
    author: 'Đinh Công Huỳnh',
    sections: [
      '1: Xin dâng lên Chúa những tâm tình mùa vọng, từ bao ngày mỏi mòn chờ mong.\n' +
        'Tim con khao khát một Vị Thiên Sai, đem ánh hồng xua lấp đêm dài.',
      '2: Bao nhiêu năm tháng chúng con luôn đợi chờ, mưa thấm nhuần vào hồn cằn khô.\n' +
        'Như nai kia khát một dòng sông xanh, để tâm hồn thấm mát ơn lành.',
      '3: Muôn dân trông ngóng Đấng Cứu Tinh từ trời, đem an bình giải hòa mọi nơi.\n' +
        'Dương gian mơ ước một ngày yên vui, nhờ ơn Ngài xóa hết tội đời.',
      '4: Xin dâng lên Chúa những tâm tư muộn phiền, những vất vả cùng ngày bình yên.\n' +
        'Nên như hy lễ mừng Ngài quang lâm, dâng tiến về Con Chúa nhân lành.',
      'ĐK: Cùng dâng lên Chúa rất nhân hiền này ước mơ đợi mong Chúa đến.\n' +
        'Con xin dâng lên bánh thơm rượu nồng mong Chúa nhận cho những tấm lòng.',
    ],
  },
  {
    file: '3 troicaohoi.pdf',
    title: 'Trời Cao Hỡi!',
    author: 'Lm. Thành Tâm',
    sections: [
      '1: Trời cao hỡi xin thương cho Vị Công Chính mau giáng trần tựa sương mát tỏa lan trên toàn dân.\n' +
        'Từ ngàn mây hỡi xin Ngài hãy đến như mưa nhuần và đất hỡi hãy mở ra cho xuất hiện Đấng Cứu Tinh.',
      '2: Trời cao hỡi xin thương cho Vị Công Chính mau giáng trần hầu cứu vớt thế gian đang lầm than.\n' +
        'Từ ngàn mây hỡi xin Ngài đổ xuống ơn giao hòa mà giải phá những âm mưu gây oán thù giữa các dân.',
      '3: Trời cao hỡi xin thương cho Vị Công Chính mau giáng trần hầu tẩy xóa chúng con khỏi tội khiên.\n' +
        'Vì là tình thương xin Ngài nâng đỡ bao tâm hồn vì chân lý phải gian truân đang ngóng chờ Chúa đoái thương.',
      'ĐK: Hãy đến hỡi Vị Công Chính như mưa nhuần tuôn rưới ngập tràn.\n' +
        'Hãy đến xin Ngài hãy đến! Này trần gian đêm ngày trông ngóng.\n' +
        'Hãy đến hỡi Vị Công Chính từ trời cao xin đến viếng thăm.\n' +
        'Xin thương Ngài ơi hãy đến! Này trần gian đêm ngày chờ mong.',
    ],
  },
  {
    file: '4 cungchuctrinhvuong.pdf',
    title: 'Cung Chúc Trinh Vương',
    author: 'Lm. Hoài Đức',
    sections: [
      '1: Cung chúc Trinh Vương không hề nhiễm tội truyền.\nThật Mẹ là Mẹ Thiên Chúa, Mẹ khiết trinh trọn đời.\n' +
        'Cung chúc Trinh Vương là kho tích ơn thiêng.\nMẹ đã hy sinh hiệp thông để cứu chuộc nhân loại.',
      '2: Cung chúc Trinh Vương Mẹ quyền phép khôn lường.\nVì Mẹ đầy ơn Thiên Chúa Mẹ Nữ Vương muôn loài.\n' +
        'Cung chúc Trinh Vương Mẹ nhân ái yêu đương.\nMẹ cứu giúp ai lạc bước, ai khốn khổ trên đời.',
      '3: Nhưng đáng thương thay nhân loại đã trở lòng.\nLàm nên mạo gai nhọn sắc rạch nát tim Mẹ lành.\n' +
        'Mong ước Trinh Vương lượng tha thứ bao dung.\nCho thế nhân bao tội lỗi xin Đức Mẹ thương tình.',
      '4: Con muốn vang cung với thần thánh trên trời.\nVà bao người lành dưới thế ngợi chúc Mẹ Thiên Đình.\n' +
        'Cung chúc Trinh Vương chiều hôm với ban mai.\nCon muốn mến yêu Mẹ mãi, con mến yêu tận tình.',
      'ĐK: Mẹ Ma-ri-a! Ai là không được Mẹ thương đến.\nKhốn thay nhân loại mê đắm nên lãng quên.\n' +
        'Mẹ Fa-ti-ma! Con nguyện xin đền tạ yêu mến.\nMuốn hy sinh nhiều yên ủi Mẹ khỏi ưu phiền.',
    ],
  },
]

describe('extractSong (week 3 PDFs)', () => {
  for (const c of cases) {
    it.skipIf(!existsSync(pdf(c.file)))(c.file, async () => {
      const song = await extractSong(new Uint8Array(readFileSync(pdf(c.file))))
      expect(song.title).toBe(c.title)
      expect(song.author).toBe(c.author)
      expect(texts(song)).toEqual(c.sections)
    })
  }
})
