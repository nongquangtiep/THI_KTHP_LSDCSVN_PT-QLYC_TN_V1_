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

def explode_paragraph_lines(p):
    """Tách đoạn văn có chứa ngắt dòng mềm (Shift+Enter / \\n) thành từng dòng độc lập kèm trạng thái bôi đỏ."""
    if not p.runs:
        raw = p.text or ""
        return [{'raw': seg, 'text': clean_text(seg), 'has_red': False} for seg in raw.split('\n') if clean_text(seg)]

    lines = []
    cur_raw = []
    cur_red = False

    for r in p.runs:
        r_txt = r.text or ""
        if not r_txt:
            continue
        r_red = is_red_run(r)
        parts = r_txt.split('\n')
        for idx, part in enumerate(parts):
            if part:
                cur_raw.append(part)
                if clean_text(part) and r_red:
                    cur_red = True
            if idx < len(parts) - 1:
                raw_joined = ''.join(cur_raw)
                cleaned = clean_text(raw_joined)
                if cleaned:
                    lines.append({'raw': raw_joined, 'text': cleaned, 'has_red': cur_red})
                cur_raw = []
                cur_red = False

    if cur_raw:
        raw_joined = ''.join(cur_raw)
        cleaned = clean_text(raw_joined)
        if cleaned:
            lines.append({'raw': raw_joined, 'text': cleaned, 'has_red': cur_red})

    return lines

def parse_docx(file_path, subject_id, lesson_name='Bài 1', lesson_num=1, id_start=1):
    doc = docx.Document(file_path)
    stream = []
    for child in doc.element.body:
        if isinstance(child, CT_P):
            p = docx.text.paragraph.Paragraph(child, doc)
            for ln in explode_paragraph_lines(p):
                stream.append(('line', ln))
        elif isinstance(child, CT_Tbl):
            stream.append(('table', docx.table.Table(child, doc)))

    q_blocks = []
    curr_q = None

    for kind, el in stream:
        if kind == 'line':
            txt = el['text']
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

    for b_idx, b in enumerate(q_blocks):
        q_num = b['q_num']
        prompt = b['prompt']
        items = b['items']
        q_id = id_start + b_idx

        tables = [el for kind, el in items if kind == 'table']
        line_objs = [el for kind, el in items if kind == 'line' and el['text']]
        p_texts = [ln['text'] for ln in line_objs]

        # 1. Dạng câu hỏi Đúng / Sai (True / False)
        is_tf = any(p.lower().rstrip('.') in ['đúng', 'sai'] for p in p_texts) or 'đúng/sai' in prompt.lower()
        if is_tf and not tables:
            items_tf = []
            curr_statement = None
            for ln in line_objs:
                txt = ln['text']
                txt_lower = txt.lower().rstrip('.')
                if txt_lower in ['đúng', 'sai']:
                    if curr_statement:
                        clean_stmt = re.sub(r'\s*(?:[-–—]+>?|:)\s*$', '', curr_statement).strip()
                        items_tf.append({
                            'statement': clean_stmt,
                            'correct': (txt_lower == 'đúng')
                        })
                        curr_statement = None
                else:
                    if curr_statement:
                        curr_statement += ' ' + txt
                    else:
                        curr_statement = txt

            is_text_tf = (subject_id == 'ql_yeu_cau')
            q_obj = {
                'id': q_id,
                'subject': subject_id,
                'lesson': lesson_name,
                'lesson_num': lesson_num,
                'q_num': q_num,
                'is_thuong_xuyen': False,
                'test_group': None,
                'type': 'true_false',
                'tf_input_mode': 'text' if is_text_tf else 'choice',
                'question': prompt,
                'instruction': 'Nhập "Đúng" hoặc "Sai" vào ô trả lời cho từng phát biểu' if is_text_tf else 'Xác định tính Đúng / Sai cho từng nhận định',
                'items': items_tf
            }
            parsed_questions.append(q_obj)

        # 2. Dạng câu hỏi bảng: Phân loại 2 cột (drag_drop_categorize) hoặc Ghép vế / Điền từ (drag_drop_match)
        elif tables:
            table = tables[0]
            pool_candidates = []
            context_paragraphs = []

            for ln in line_objs:
                raw_txt = ln['raw']
                clean_p = ln['text']
                if not clean_p or re.match(r'^[.,;:!?]+$', clean_p):
                    continue

                has_multi_sep = bool(re.search(r'\t|[ \xa0]{3,}', raw_txt))
                has_blank = bool(re.search(r'_{2,}', clean_p))
                is_prompt_line = bool(re.match(r'^(Hãy|Yêu cầu|Chọn|Điền|Kéo)\s+.*(kéo|thả|chỗ trống|tương ứng|hoàn thiện)', clean_p, re.IGNORECASE))

                if has_blank or is_prompt_line or (len(clean_p) > 100 and not has_multi_sep):
                    context_paragraphs.append(clean_p)
                    continue

                chunks = [clean_text(c) for c in re.split(r'(?:\t|[ \xa0]{3,}|\n|\r)+', raw_txt) if clean_text(c)]
                for c in chunks:
                    if (
                        re.match(r'^[.,;:!?]+$', c)
                        or re.match(r'^Sinh viên chọn.*', c, re.IGNORECASE)
                        or re.search(r'\(để kéo thả\)\s*:?\s*$', c, re.IGNORECASE)
                    ):
                        continue
                    pool_candidates.append(c)

            def cell_has_red(cell):
                return any(is_red_run(r) for p in cell.paragraphs for r in p.runs)

            is_two_col_header_table = (
                len(table.rows) >= 2
                and len(table.rows[0].cells) == 2
                and not cell_has_red(table.rows[0].cells[0])
                and not cell_has_red(table.rows[0].cells[1])
                and (cell_has_red(table.rows[1].cells[0]) or cell_has_red(table.rows[1].cells[1]))
            )

            col0_items, col1_items = [], []
            if is_two_col_header_table:
                for row in table.rows[1:]:
                    for p in row.cells[0].paragraphs:
                        if clean_text(p.text): col0_items.append(clean_text(p.text))
                    if len(row.cells) > 1:
                        for p in row.cells[1].paragraphs:
                            if clean_text(p.text): col1_items.append(clean_text(p.text))

            # Bảng Phân loại 2 cột thực sự: mỗi cột chứa từ 2 mục trở lên (hoặc đề yêu cầu xếp vào cột)
            is_categorize_table = is_two_col_header_table and (
                max(len(col0_items), len(col1_items)) >= 2
                or 'vào cột' in prompt.lower()
                or 'vào các cột' in prompt.lower()
            )

            def norm_blank(s):
                return re.sub(r'[\s_."\u201c\u201d]+', '', s).lower()

            table_left_norms = {
                norm_blank(clean_text(r.cells[0].text))
                for r in table.rows if len(r.cells) >= 1
            }
            filtered_contexts = [
                cp for cp in context_paragraphs
                if norm_blank(cp) not in table_left_norms
            ]

            full_question = prompt
            if filtered_contexts:
                full_question = prompt + "\n\n" + "\n\n".join(filtered_contexts)

            if is_categorize_table:
                col_titles = [
                    clean_text(table.rows[0].cells[0].text),
                    clean_text(table.rows[0].cells[1].text)
                ]
                categories = [
                    {'title': col_titles[0], 'items': []},
                    {'title': col_titles[1], 'items': []}
                ]
                all_items = []
                seen_texts = set()

                for col_idx, c_items in enumerate([col0_items, col1_items]):
                    for item_txt in c_items:
                        if item_txt not in seen_texts:
                            seen_texts.add(item_txt)
                            categories[col_idx]['items'].append(item_txt)
                            all_items.append({
                                'text': item_txt,
                                'category': col_titles[col_idx]
                            })

                for c in pool_candidates:
                    if c not in seen_texts:
                        seen_texts.add(c)
                        all_items.append({'text': c, 'category': None})

                q_obj = {
                    'id': q_id,
                    'subject': subject_id,
                    'lesson': lesson_name,
                    'lesson_num': lesson_num,
                    'q_num': q_num,
                    'is_thuong_xuyen': False,
                    'test_group': None,
                    'type': 'drag_drop_categorize',
                    'question': full_question if full_question else 'Kéo thả đáp án đúng vào cột dưới đây:',
                    'instruction': 'Kéo thả hoặc chạm chọn từng nội dung để phân loại vào 2 cột tương ứng',
                    'categories': categories,
                    'all_items': all_items
                }
                parsed_questions.append(q_obj)
                continue

            pairs = []
            if is_two_col_header_table and len(col0_items) == 1 and len(col1_items) == 1:
                # Bảng ngang 2x2 dạng 1-1: Hàng 0 là 2 vế câu hỏi / chỗ trống (1), (2); Hàng 1 là 2 đáp án tương ứng
                for col_idx, ans_txt in enumerate([col0_items[0], col1_items[0]]):
                    hdr_txt = clean_text(table.rows[0].cells[col_idx].text)
                    if hdr_txt and ans_txt:
                        pairs.append({'left': hdr_txt, 'right': ans_txt})
            else:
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
                'id': q_id,
                'subject': subject_id,
                'lesson': lesson_name,
                'lesson_num': lesson_num,
                'q_num': q_num,
                'is_thuong_xuyen': False,
                'test_group': None,
                'type': 'drag_drop_match',
                'question': full_question if full_question else 'Kéo thả đáp án vào ô tương ứng:',
                'instruction': 'Kéo thả hoặc chạm chọn đáp án tương ứng vào ô trống',
                'pairs': pairs,
                'options_pool': options_pool
            }
            parsed_questions.append(q_obj)

        # 3. Dạng trắc nghiệm chuẩn (Single choice / Multiple choice)
        else:
            options = []
            custom_instruction = None
            extra_prompts = []

            # Lọc bỏ dòng "Trả lời:" đơn lẻ
            filtered_lines = [
                ln for ln in line_objs
                if not re.match(r'^Trả\s*lời\s*:?\s*$', ln['text'], re.IGNORECASE)
            ]

            has_lettered_opts = any(
                re.match(r'^([A-F])[\s.)\-:]\s*(.*)', ln['text'])
                for ln in filtered_lines
            )

            if has_lettered_opts:
                for ln in filtered_lines:
                    txt = ln['text']
                    if re.match(r'^Sinh viên chọn \d+ phương án.*', txt, re.IGNORECASE):
                        custom_instruction = txt
                        continue

                    m_opt = re.match(r'^([A-F])[\s.)\-:]\s*(.*)', txt)
                    if m_opt:
                        letter = m_opt.group(1).upper()
                        content = clean_text(m_opt.group(2))
                        options.append({
                            'letter': letter,
                            'text': content,
                            'has_red': ln['has_red']
                        })
                    elif options:
                        options[-1]['text'] += ' ' + txt
                        if ln['has_red']:
                            options[-1]['has_red'] = True
                    else:
                        extra_prompts.append(txt)
            else:
                # Các phương án không đánh chữ A, B, C, D ở đầu (ví dụ Bài 2 Câu 20, 21, 22 môn QL Yêu Cầu)
                inst_idx = None
                for i_ln, ln in enumerate(filtered_lines):
                    if re.match(r'^Sinh viên chọn \d+ phương án.*', ln['text'], re.IGNORECASE):
                        custom_instruction = ln['text']
                        inst_idx = i_ln
                        break

                if inst_idx is not None:
                    extra_prompts.extend(ln['text'] for ln in filtered_lines[:inst_idx])
                    opt_lines = filtered_lines[inst_idx + 1:]
                elif len(filtered_lines) > 4 and not any(ln['has_red'] for ln in filtered_lines[:-4]) and any(ln['has_red'] for ln in filtered_lines[-4:]):
                    extra_prompts.extend(ln['text'] for ln in filtered_lines[:-4])
                    opt_lines = filtered_lines[-4:]
                else:
                    opt_lines = filtered_lines

                letters_seq = ['A', 'B', 'C', 'D', 'E', 'F']
                for o_i, ln in enumerate(opt_lines):
                    options.append({
                        'letter': letters_seq[o_i] if o_i < len(letters_seq) else '?',
                        'text': ln['text'],
                        'has_red': ln['has_red']
                    })

            if extra_prompts:
                prompt = (prompt + "\n" + "\n".join(extra_prompts)).strip()

            clean_opts = []
            correct_answers = []
            letters = ['A', 'B', 'C', 'D', 'E', 'F']

            for opt_idx, opt in enumerate(options):
                let = opt['letter'] if opt['letter'] in letters else letters[min(opt_idx, len(letters) - 1)]
                clean_opts.append(f"{let}. {opt['text']}")
                if opt['has_red']:
                    correct_answers.append(opt_idx)

            if not correct_answers:
                correct_answers = [0]

            is_multi = len(correct_answers) > 1 or bool(re.search(r'chọn\s+[2-9]\s+(đáp án|phương án)', prompt.lower()))
            q_type = 'multiple_choice' if is_multi else 'single_choice'

            default_inst = 'Chọn các đáp án đúng' if is_multi else 'Chọn 1 đáp án đúng nhất (Bấm để biết kết quả tức thì)'
            instruction = custom_instruction if custom_instruction else default_inst

            q_obj = {
                'id': q_id,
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

    DEFAULT_SUBJECT_META = {
        "lich_su_dang": {
            "id": "lich_su_dang",
            "name": "Lịch sử ĐCSVN",
            "shortName": "Lịch Sử Đảng",
            "icon": "🏛️",
            "folder": "Lịch sử ĐCSVN",
            "description": "Ngân hàng câu hỏi trắc nghiệm môn Lịch sử Đảng Cộng sản Việt Nam",
            "badge": "Chờ nạp đề",
            "lessons": [{"id": "all", "name": "Tất cả", "count": 0}],
            "questions": []
        },
        "ql_yeu_cau": {
            "id": "ql_yeu_cau",
            "name": "Phân tích và Quản lý yêu cầu",
            "shortName": "Quản Lý Yêu Cầu",
            "icon": "📊",
            "folder": "Phân tích và Quản lý yêu cầu",
            "description": "Ngân hàng câu hỏi trắc nghiệm môn Phân tích và Quản lý yêu cầu phần mềm",
            "badge": "Chờ nạp đề",
            "lessons": [{"id": "all", "name": "Tất cả", "count": 0}],
            "questions": []
        },
        "mang_lan": {
            "id": "mang_lan",
            "name": "Công nghệ mạng LAN",
            "shortName": "Mạng LAN",
            "icon": "🌐",
            "folder": "Công nghệ mạng LAN",
            "description": "Ngân hàng câu hỏi trắc nghiệm môn Công nghệ mạng LAN",
            "badge": "Chờ nạp đề",
            "lessons": [{"id": "all", "name": "Tất cả", "count": 0}],
            "questions": []
        }
    }
    for sid, meta in DEFAULT_SUBJECT_META.items():
        if sid not in subjects:
            subjects[sid] = meta

    # Xóa bỏ các môn đã ngừng sử dụng nếu còn sót trong subjects.json
    for obsolete_id in ['phan_tan']:
        subjects.pop(obsolete_id, None)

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

        docx_files = [f for f in os.listdir(folder_path) if f.lower().endswith('.docx') and not f.startswith('~$')]
        if not docx_files:
            continue

        all_subject_questions = []
        lessons_info = [{"id": "all", "name": "Tất cả", "count": 0}]

        def sort_key(fname):
            m = re.search(r'\d+', fname)
            return int(m.group(0)) if m else 999

        for docx_idx, docx_name in enumerate(sorted(docx_files, key=sort_key)):
            docx_path = os.path.join(folder_path, docx_name)
            lesson_title = os.path.splitext(docx_name)[0]
            lesson_title = re.sub(r'^Baif\s+', 'Bài ', lesson_title, flags=re.IGNORECASE)
            lesson_num = docx_idx + 1

            m_num = re.search(r'\d+', lesson_title)
            if m_num:
                lesson_num = int(m_num.group(0))

            print(f"-> Đang xử lý [{subjects[subject_id]['name']}] - {docx_name}...")
            qs = parse_docx(docx_path, subject_id, lesson_title, lesson_num, id_start=len(all_subject_questions) + 1)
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
