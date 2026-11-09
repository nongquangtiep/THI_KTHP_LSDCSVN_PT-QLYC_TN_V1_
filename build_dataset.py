import docx
import re
import json
import sys

def is_red_run(r):
    # Check if run has red color
    if r.font.color and r.font.color.rgb:
        hex_code = f"{r.font.color.rgb}".upper()
        try:
            rv = int(hex_code[0:2], 16)
            gv = int(hex_code[2:4], 16)
            bv = int(hex_code[4:6], 16)
            # High red, low green and blue
            if rv > 150 and gv < 100 and bv < 100:
                return True
        except:
            pass
        if any(hex_code.startswith(p) for p in ['EE', 'FF', 'C0', 'ED', 'E5', 'CC', 'D9', 'BA', 'A0', 'B2', 'C5']):
            return True
    return False

def clean_text(s):
    if not s:
        return ""
    # Normalize unicode non-breaking spaces and zero-width spaces
    s = s.replace('\xa0', ' ').replace('\u200b', '').replace('\ufeff', '').strip()
    s = re.sub(r'[ \t]+', ' ', s)
    return s

def build_questions_from_docx(docx_path='Bài 1.docx'):
    doc = docx.Document(docx_path)
    
    raw_questions = []
    current_q = None
    
    for i, p in enumerate(doc.paragraphs):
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
                'options': [],
                'p_elements': [p]
            }
        elif current_q:
            current_q['p_elements'].append(p)
            has_red = any(is_red_run(r) for r in p.runs)
            current_q['options'].append({
                'text': text,
                'has_red': has_red,
                'p': p
            })
            
    if current_q:
        raw_questions.append(current_q)
        
    print(f"Tổng số câu hỏi tìm thấy: {len(raw_questions)}")
    
    processed = []
    letters_map = {'A': 0, 'B': 1, 'C': 2, 'D': 3}
    
    for idx, rq in enumerate(raw_questions):
        q_id = idx + 1
        q_num = rq['q_num']
        prompt = rq['prompt']
        
        opts = rq['options']
        if len(opts) != 4:
            raise ValueError(f"Câu {q_num} có {len(opts)} lựa chọn (yêu cầu 4)!")
            
        clean_opts = []
        correct_answers = []
        
        for opt_idx, opt in enumerate(opts):
            opt_text = opt['text']
            # Chuẩn hóa prefix A. B. C. D.
            m_opt = re.match(r'^([A-D])[\s.)\-:]\s*(.*)', opt_text, re.IGNORECASE)
            if not m_opt:
                raise ValueError(f"Câu {q_num} phương án {opt_idx} không khớp mẫu A-D: {opt_text}")
                
            letter = m_opt.group(1).upper()
            content = clean_text(m_opt.group(2))
            formatted_opt = f"{letter}. {content}"
            clean_opts.append(formatted_opt)
            
            if opt['has_red']:
                correct_answers.append(opt_idx)
                
        if len(correct_answers) != 1:
            raise ValueError(f"Câu {q_num} có {len(correct_answers)} đáp án bôi đỏ (yêu cầu 1)!")
            
        q_data = {
            "id": q_id,
            "lesson": "Bài 1",
            "lesson_num": 1,
            "q_num": q_num,
            "is_thuong_xuyen": False,
            "test_group": None,
            "type": "single_choice",
            "question": prompt,
            "instruction": "Chọn 1 đáp án đúng nhất (Bấm chọn để biết kết quả tức thì)",
            "options": clean_opts,
            "correct_answers": correct_answers
        }
        processed.append(q_data)
        
    return processed

if __name__ == '__main__':
    questions = build_questions_from_docx('Bài 1.docx')
    print(f"Xử lý thành công {len(questions)} câu hỏi chuẩn!")
    
    # Save questions.json
    with open('questions.json', 'w', encoding='utf-8') as f:
        json.dump(questions, f, ensure_ascii=False, indent=2)
    print("-> Đã lưu questions.json")
    
    # Save questions-data.js
    with open('questions-data.js', 'w', encoding='utf-8') as f:
        f.write("/**\n")
        f.write(" * Lịch Sử Đảng - Bài 1 Quiz Questions Data\n")
        f.write(" * Tự động trích xuất từ Bài 1.docx (30 câu trắc nghiệm chuẩn)\n")
        f.write(" * Đáp án bôi đỏ trong tài liệu là đáp án đúng\n")
        f.write(" */\n")
        f.write("window.QUIZ_QUESTIONS = ")
        json.dump(questions, f, ensure_ascii=False, indent=2)
        f.write(";\n")
    print("-> Đã lưu questions-data.js")
    
    # In danh sách đáp án để kiểm tra lần cuối
    print("\n--- BẢNG ĐÁP ÁN BÔI ĐỎ CHI TIẾT ---")
    letters = ['A', 'B', 'C', 'D']
    for q in questions:
        c = q['correct_answers'][0]
        print(f"Câu {q['q_num']:2d}: {letters[c]} -> {q['options'][c]}")

