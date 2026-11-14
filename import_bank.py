import os
import re
import json
import docx
from docx.oxml.text.paragraph import CT_P
from docx.oxml.table import CT_Tbl

BANK_ROOT = os.path.join(os.path.dirname(__file__), 'Ngân Hàng Câu Hỏi')

SUBJECT_FOLDER_MAP = {
    'lịch sử đcsvn': 'lich_su_dang',
    'lich su dcsvn': 'lich_su_dang',
    'lich su dang': 'lich_su_dang',
    'lịch sử đảng': 'lich_su_dang',
    'công nghệ mạng lan': 'mang_lan',
    'cong nghe mang lan': 'mang_lan',
    'mạng lan': 'mang_lan',
    'mang lan': 'mang_lan',
    'phát triển ứng dụng phân tán': 'phan_tan',
    'phat trien ung dung phan tan': 'phan_tan',
    'ứng dụng phân tán': 'phan_tan',
    'ung dung phan tan': 'phan_tan',
    'phân tích và quản lý yêu cầu': 'ql_yeu_cau',
    'phan tich va quan ly yeu cau': 'ql_yeu_cau',
    'quản lý yêu cầu': 'ql_yeu_cau',
    'quan ly yeu cau': 'ql_yeu_cau'
}

def clean_text(s):
    if not s:
        return ""
    s = s.replace('\xa0', ' ').replace('\u200b', '').replace('\ufeff', '').strip()
    return re.sub(r'[ \t]+', ' ', s)

def is_red_run(r):
    if r.font and r.font.color and r.font.color.rgb:
        hex_code = f"{r.font.color.rgb}".upper()
        try:
            rv = int(hex_code[0:2], 16)
            gv = int(hex_code[2:4], 16)
            bv = int(hex_code[4:6], 16)
            if rv > 150 and gv < 100 and bv < 100:
                return True
        except:
            pass
        if any(hex_code.startswith(p) for p in ['EE', 'FF', 'C0', 'ED', 'E5', 'CC', 'D9', 'BA', 'A0', 'B2', 'C5']):
            return True
    return False

def parse_docx(file_path, subject_id, lesson_name='Bài 1', lesson_num=1):
    doc = docx.Document(file_path)
    elements = []
    for child in doc.element.body:
        if isinstance(child, CT_P):
            elements.append(('p', docx.text.paragraph.Paragraph(child, doc)))
        elif isinstance(child, CT_Tbl):
            elements.append(('table', docx.table.Table(child, doc)))

    q_blocks = []
    curr_q = None

    for kind, el in elements:
        if kind == 'p':
            txt = clean_text(el.text)
            m = re.match(r'^Câu\s*(\d+)[:.]?\s*(.*)', txt, re.IGNORECASE)
            if m:
                if curr_q:
                    q_blocks.append(curr_q)
                curr_q = {
                    'q_num': int(m.group(1)),
                    'prompt': clean_text(m.group(2)),
                    'items': []
                }
                continue
        if curr_q:
            curr_q['items'].append((kind, el))

    if curr_q:
        q_blocks.append(curr_q)

    parsed_questions = []

    for b in q_blocks:
        q_num = b['q_num']
        prompt = b['prompt']
        items = b['items']

        tables = [el for kind, el in items if kind == 'table']

        if tables:
            # Dạng câu hỏi kéo thả ghép vế / điền từ với bảng (Drag and drop match)
            table = tables[0]
            pool_candidates = []
            for kind, el in items:
                if kind == 'p':
                    raw_txt = el.text
                    if not raw_txt: continue
                    chunks = [clean_text(c) for c in re.split(r'[\t\n\r]+', raw_txt) if clean_text(c)]
                    for c in chunks:
                        if re.match(r'^Sinh viên chọn.*', c, re.IGNORECASE):
                            continue
                        pool_candidates.append(c)

            pairs = []
            for row in table.rows:
                if len(row.cells) >= 2:
                    left_text = clean_text(row.cells[0].text)
                    right_text = clean_text(row.cells[1].text)
                    if left_text and right_text:
                        pairs.append({
                            'left': left_text,
                            'right': right_text
                        })

            options_pool = []
            for p in pairs:
                if p['right'] not in options_pool:
                    options_pool.append(p['right'])
            for c in pool_candidates:
                if c not in options_pool:
                    options_pool.append(c)

            q_obj = {
                'id': q_num,
                'subject': subject_id,
                'lesson': lesson_name,
                'lesson_num': lesson_num,
                'q_num': q_num,
                'is_thuong_xuyen': False,
                'test_group': None,
                'type': 'drag_drop_match',
                'question': prompt if prompt else 'Kéo thả đáp án vào ô tương ứng:',
                'instruction': 'Kéo thả hoặc chạm chọn đáp án tương ứng vào ô trống',
                'pairs': pairs,
                'options_pool': options_pool
            }
            parsed_questions.append(q_obj)
        else:
            # Dạng trắc nghiệm chuẩn (Single choice / Multiple choice)
            options = []
            custom_instruction = None

            for kind, el in items:
                if kind != 'p': continue
                txt = clean_text(el.text)
                if not txt: continue

                # Nhận diện dòng hướng dẫn (Prompt/Instruction), không coi là phương án lựa chọn!
                if re.match(r'^Sinh viên chọn \d+ phương án.*', txt, re.IGNORECASE):
                    custom_instruction = txt
                    continue

                m_opt = re.match(r'^([A-D])[\s.)\-:]\s*(.*)', txt, re.IGNORECASE)
                has_red = any(is_red_run(r) for r in el.runs)

                if m_opt:
                    letter = m_opt.group(1).upper()
                    content = clean_text(m_opt.group(2))
                    options.append({
                        'letter': letter,
                        'text': content,
                        'has_red': has_red
                    })
                elif options:
                    # Nối dòng cho phương án bị ngắt đoạn trong Word
                    options[-1]['text'] += ' ' + txt
                    if has_red:
                        options[-1]['has_red'] = True

            clean_opts = []
            correct_answers = []
            letters = ['A', 'B', 'C', 'D']

            for opt_idx, opt in enumerate(options):
                let = opt['letter'] if opt['letter'] in letters else letters[min(opt_idx, 3)]
                clean_opts.append(f"{let}. {opt['text']}")
                if opt['has_red']:
                    correct_answers.append(opt_idx)

            if not correct_answers:
                correct_answers = [0]

            is_multi = len(correct_answers) > 1 or ('chọn' in prompt.lower() and ('đáp án đúng' in prompt.lower() or 'đáp án sai' in prompt.lower()))
            q_type = 'multiple_choice' if is_multi else 'single_choice'
            
            default_inst = 'Chọn các đáp án đúng' if is_multi else 'Chọn 1 đáp án đúng nhất (Bấm để biết kết quả tức thì)'
            instruction = custom_instruction if custom_instruction else default_inst

            q_obj = {
                'id': q_num,
                'subject': subject_id,
                'lesson': lesson_name,
                'lesson_num': lesson_num,
                'q_num': q_num,
                'is_thuong_xuyen': False,
                'test_group': None,
                'type': q_type,
                'question': prompt,
                'instruction': instruction,
                'options': clean_opts,
                'correct_answers': correct_answers
            }
            parsed_questions.append(q_obj)

    return parsed_questions

def scan_and_rebuild():
    if not os.path.exists('subjects.json'):
        print("Không tìm thấy subjects.json, hãy chạy build_subject_bank.py trước!")
        return

    with open('subjects.json', 'r', encoding='utf-8') as f:
        subjects = json.load(f)

    total_loaded = 0

    for folder_name in os.listdir(BANK_ROOT):
        folder_path = os.path.join(BANK_ROOT, folder_name)
        if not os.path.isdir(folder_path):
            continue

        normalized_folder = folder_name.strip().lower()
        subject_id = SUBJECT_FOLDER_MAP.get(normalized_folder)
        if not subject_id or subject_id not in subjects:
            print(f"Bỏ qua thư mục chưa định nghĩa: {folder_name}")
            continue

        # Tìm các file .docx trong thư mục môn học
        docx_files = [f for f in os.listdir(folder_path) if f.lower().endswith('.docx') and not f.startswith('~$')]
        if not docx_files:
            continue

        all_subject_questions = []
        lessons_info = [{"id": "all", "name": "Tất cả", "count": 0}]

        for docx_idx, docx_name in enumerate(sorted(docx_files)):
            docx_path = os.path.join(folder_path, docx_name)
            lesson_title = os.path.splitext(docx_name)[0]
            lesson_num = docx_idx + 1

            m_num = re.search(r'\d+', lesson_title)
            if m_num:
                lesson_num = int(m_num.group(0))

            print(f"-> Đang xử lý [{subjects[subject_id]['name']}] - {docx_name}...")
            qs = parse_docx(docx_path, subject_id, lesson_title, lesson_num)
            all_subject_questions.extend(qs)
            lessons_info.append({
                "id": str(lesson_num),
                "name": lesson_title,
                "count": len(qs)
            })

        lessons_info[0]["count"] = len(all_subject_questions)
        subjects[subject_id]["questions"] = all_subject_questions
        subjects[subject_id]["lessons"] = lessons_info
        subjects[subject_id]["badge"] = f"{len(all_subject_questions)} câu"
        total_loaded += len(all_subject_questions)
        print(f"==> Đã nạp {len(all_subject_questions)} câu hỏi cho môn {subjects[subject_id]['name']}")

    # Lưu lại subjects.json và questions-data.js
    with open('subjects.json', 'w', encoding='utf-8') as f:
        json.dump(subjects, f, ensure_ascii=False, indent=2)

    # Đồng bộ sang questions.json cho môn Lịch sử ĐCSVN
    if 'lich_su_dang' in subjects and subjects['lich_su_dang']['questions']:
        with open('questions.json', 'w', encoding='utf-8') as f:
            json.dump(subjects['lich_su_dang']['questions'], f, ensure_ascii=False, indent=2)
        print(f"-> Đã đồng bộ {len(subjects['lich_su_dang']['questions'])} câu vào questions.json")

    js_content = f"""/**
 * NGÂN HÀNG CÂU HỎI TRẮC NGHIỆM ĐA MÔN HỌC (QUESTION BANK)
 * Tự động tạo và đồng bộ với thư mục 'Ngân Hàng Câu Hỏi'
 */

window.SUBJECTS_DATABASE = {json.dumps(subjects, ensure_ascii=False, indent=2)};

// Mặc định nạp môn Lịch sử ĐCSVN để tương thích 100% với phiên bản hiện tại
window.QUIZ_QUESTIONS = window.SUBJECTS_DATABASE["lich_su_dang"].questions;
"""
    with open('questions-data.js', 'w', encoding='utf-8') as f:
        f.write(js_content)

    print(f"\n✅ Đã quét xong toàn bộ Ngân Hàng Câu Hỏi! Tổng số câu: {total_loaded}")

if __name__ == '__main__':
    scan_and_rebuild()
