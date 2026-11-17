import json
import os

def build_bank():
    with open('questions.json', 'r', encoding='utf-8') as f:
        lsd_questions = json.load(f)

    # Đảm bảo mỗi câu có trường subject
    for q in lsd_questions:
        q['subject'] = 'lich_su_dang'

    # Nhóm bài học động theo dữ liệu câu hỏi
    lessons_map = {}
    for q in lsd_questions:
        lnum = str(q.get('lesson_num', 1))
        lname = q.get('lesson', f'Bài {lnum}')
        if lnum not in lessons_map:
            lessons_map[lnum] = {'id': lnum, 'name': lname, 'count': 0}
        lessons_map[lnum]['count'] += 1

    lessons_list = [{'id': 'all', 'name': 'Tất cả', 'count': len(lsd_questions)}]
    for lnum in sorted(lessons_map.keys(), key=lambda x: int(x) if x.isdigit() else 999):
        lessons_list.append(lessons_map[lnum])

    subjects = {
        "lich_su_dang": {
            "id": "lich_su_dang",
            "name": "Lịch sử ĐCSVN",
            "shortName": "Lịch Sử Đảng",
            "icon": "🏛️",
            "folder": "Lịch sử ĐCSVN",
            "description": f"Ôn thi trắc nghiệm Lịch sử Đảng Cộng sản Việt Nam ({len(lsd_questions)} câu chuẩn theo tài liệu)",
            "badge": f"{len(lsd_questions)} câu",
            "lessons": lessons_list,
            "questions": lsd_questions
        },
        "mang_lan": {
            "id": "mang_lan",
            "name": "Công nghệ mạng LAN",
            "shortName": "Mạng LAN",
            "icon": "🌐",
            "folder": "Công nghệ mạng LAN",
            "description": "Ngân hàng câu hỏi trắc nghiệm môn Công nghệ mạng LAN",
            "badge": "Chờ nạp đề",
            "lessons": [
                {"id": "all", "name": "Tất cả", "count": 0},
                {"id": "1", "name": "Chương 1", "count": 0}
            ],
            "questions": []
        },
        "phan_tan": {
            "id": "phan_tan",
            "name": "Phát triển ứng dụng phân tán",
            "shortName": "Ứng Dụng Phân Tán",
            "icon": "⚙️",
            "folder": "Phát triển ứng dụng phân tán",
            "description": "Ngân hàng câu hỏi trắc nghiệm môn Phát triển ứng dụng phân tán",
            "badge": "Chờ nạp đề",
            "lessons": [
                {"id": "all", "name": "Tất cả", "count": 0},
                {"id": "1", "name": "Chương 1", "count": 0}
            ],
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
            "lessons": [
                {"id": "all", "name": "Tất cả", "count": 0},
                {"id": "1", "name": "Chương 1", "count": 0}
            ],
            "questions": []
        }
    }

    # Lưu subjects.json
    with open('subjects.json', 'w', encoding='utf-8') as f:
        json.dump(subjects, f, ensure_ascii=False, indent=2)

    # Xuất ra questions-data.js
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

    print(f"Build hoàn tất! 4 môn học đã được đăng ký vào questions-data.js (Lịch sử ĐCSVN có {len(lsd_questions)} câu).")

if __name__ == '__main__':
    build_bank()
