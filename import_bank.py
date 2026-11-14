import os
import re
import json
import docx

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
    if r.font.color and r.font.color.rgb:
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
    raw_questions = []
    current_q = None

    for p in doc.paragraphs:
        text = clean_text(p.text)
        if not text:
            continue

        m = re.match(r'^Câu\s+(\d+)\s*[:.]?\s*(.*)', text, re.IGNORECASE)
        if m:
            if current_q:
                raw_questions.append(current_q)
            q_num = int(m.group(1))
            prompt = clean_text(m.group(2))
            current_q = {
                'q_num': q_num,
                'prompt': prompt,
                'options': []
            }
        elif current_q:
            has_red = any(is_red_run(r) for r in p.runs)
            current_q['options'].append({
                'text': text,
                'has_red': has_red
            })

    if current_q:
        raw_questions.append(current_q)

    questions = []
    for idx, rq in enumerate(raw_questions):
        q_num = rq['q_num']
        prompt = rq['prompt']
        opts = rq['options']

        clean_opts = []
        correct_answers = []

        for opt_idx, opt in enumerate(opts):
            opt_text = opt['text']
            m_opt = re.match(r'^([A-D])[\s.)\-:]\s*(.*)', opt_text, re.IGNORECASE)
            if m_opt:
                letter = m_opt.group(1).upper()
                content = clean_text(m_opt.group(2))
                clean_opts.append(f"{letter}. {content}")
            else:
                letters = ['A', 'B', 'C', 'D']
                letter = letters[opt_idx] if opt_idx < len(letters) else '?'
                clean_opts.append(f"{letter}. {opt_text}")

            if opt['has_red']:
                correct_answers.append(opt_idx)

        # Mặc định nếu không bôi đỏ, chọn đáp án A làm mẫu
        if not correct_answers:
            correct_answers = [0]

        is_multi = len(correct_answers) > 1
        q_type = 'multiple_choice' if is_multi else 'single_choice'
        instruction = 'Chọn các đáp án đúng' if is_multi else 'Chọn 1 đáp án đúng nhất (Bấm để biết kết quả tức thì)'

        questions.append({
            'id': idx + 1,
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
        })

    return questions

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
            # Tách tên bài, ví dụ "Bài 1.docx" -> "Bài 1"
            lesson_title = os.path.splitext(docx_name)[0]
            lesson_num = docx_idx + 1

            # Tìm số trong tên bài nếu có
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
