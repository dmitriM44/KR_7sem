"""Render the report diagrams as 1440 px PNGs using Pillow."""
import math
from functools import lru_cache
from os import environ
from pathlib import Path

from PIL import Image, ImageDraw, ImageFont

OUT = Path(__file__).resolve().parent
FONT = Path(environ.get("WINDIR", "C:/Windows")) / "Fonts" / "arial.ttf"
INK = "#19252f"
LINE = "#334a5a"
SOFT = "#f1f5f7"


@lru_cache
def font(size):
    return ImageFont.truetype(str(FONT) if FONT.exists() else "DejaVuSans.ttf", size)


def canvas(height):
    global im, d
    im = Image.new("RGB", (1440, height), "white")
    d = ImageDraw.Draw(im)


def label(x, y, value, size=34, color=INK):
    d.multiline_text((x, y), value, font=font(size), anchor="mm",
                     align="center", spacing=5, fill=color)


def node(x, y, w, h, value, *, kind="box", size=34, fill=SOFT):
    l, t, r, b = x - w / 2, y - h / 2, x + w / 2, y + h / 2
    text_width = w - 24
    if kind == "decision":
        d.polygon([(x, t), (r, y), (x, b), (l, y)], fill=fill, outline=LINE, width=4)
        text_width = w * .62
    elif kind == "data":
        delta = 30
        d.polygon([(l + delta, t), (r, t), (r - delta, b), (l, b)],
                  fill=fill, outline=LINE, width=4)
        text_width -= 2 * delta
    elif kind == "terminal":
        d.rounded_rectangle((l, t, r, b), radius=h / 2, fill=fill, outline=LINE, width=4)
    else:
        d.rectangle((l, t, r, b), fill=fill, outline=LINE, width=4)
        if kind == "procedure":
            d.line([(l + 16, t), (l + 16, b)], fill=LINE, width=4)
            d.line([(r - 16, t), (r - 16, b)], fill=LINE, width=4)
            text_width -= 32
    while any(d.textlength(row, font=font(size)) > text_width for row in value.splitlines()):
        size -= 1
    label(x, y, value, size)


def arrow(*points):
    d.line(points, fill=LINE, width=4, joint="curve")
    (x, y), (r, b) = points[-2:]
    angle = math.atan2(b - y, r - x)
    d.polygon([(r, b)] + [
        (r - 17 * math.cos(angle + shift), b - 17 * math.sin(angle + shift))
        for shift in (-.45, .45)
    ], fill=LINE)


def save(name):
    im.save(OUT / (name + ".png"))


def roles():
    canvas(530)
    node(248, 254, 375, 110, "Пользователь\nпроверяет правило")
    node(248, 425, 375, 115, "Тот же пользователь\nпри демонстрации")
    node(1007, 254, 775, 130, "Создать и сохранить правило\nВвести данные и выполнить проверку")
    node(1007, 425, 775, 130, "Посмотреть деревья и историю\nПрименить или проверить грамматику")
    for y in (254, 425):
        arrow((436, y), (619, y))
    label(720, 65, "Один интерфейс для обычной проверки и демонстрации", 38)
    save("roles")


def architecture():
    canvas(620)
    d.rectangle((350, 104, 1090, 588), outline=LINE, width=4)
    label(720, 139, "Один процесс Node.js", 40)
    node(154, 238, 258, 118, "Браузер\nHTML, CSS, JS")
    node(720, 238, 550, 118, "Express\nHTTP API и статические страницы")
    node(538, 456, 338, 155, "Ядро\nПарсер, оптимизатор,\nкэш и интерпретатор", size=32)
    node(917, 456, 292, 155, "Prisma Client\nДоступ к БД")
    node(1261, 456, 274, 155, "PostgreSQL\nПравила, грамматики,\nжурнал", size=29)
    arrow((283, 228), (445, 228))
    arrow((445, 252), (283, 252))
    label(278, 158, "HTTP / JSON", 29)
    arrow((538, 297), (538, 378))
    arrow((917, 297), (917, 378))
    arrow((1063, 443), (1124, 443))
    arrow((1124, 471), (1063, 471))
    save("architecture")


def pipeline():
    canvas(790)
    label(365, 46, "Подготовка при сохранении", 39)
    label(1075, 46, "Исполнение по запросу", 39)
    columns = [
        (365, ["Текст правила и грамматика", "Токены → исходное дерево", "Обход и оптимизация дерева",
               "Подготовить снимок с метриками", "Записать правило", "Опубликовать активный снимок"]),
        (1075, ["Идентификатор правила и JSON", "Выбрать готовый активный снимок", "Вычислить оптимизированный AST",
                "Получить значение или ошибку", "Записать итог в журнал", "Ответить после записи"]),
    ]
    for x, values in columns:
        for i, value in enumerate(values):
            y = 112 + 101 * i
            node(x, y, 642, 65, value, size=32)
            if i:
                arrow((x, y - 101 + 33), (x, y - 33))
    d.line([(721, 81), (721, 669)], fill="#acbac2", width=2)
    label(365, 706, "Ошибка разбора или записи\nпрерывает публикацию", 31)
    label(1075, 706, "Отказ до вычисления\nне создаёт запись журнала", 31)
    save("pipeline")


def ast():
    canvas(565)
    label(360, 54, "Исходное дерево, 5 узлов", 38)
    label(1080, 54, "После свёртки, 3 узла", 38)
    for x in (360, 1080):
        node(x, 149, 255, 72, "Сравнение >")
        arrow((x - 56, 186), (x - 150, 262))
        arrow((x + 56, 186), (x + 150, 262))
        node(x - 150, 300, 260, 72, "Имя x")
    node(510, 300, 252, 72, "Произведение *")
    node(1230, 300, 250, 72, "Литерал 10")
    arrow((458, 337), (392, 410))
    arrow((563, 337), (633, 410))
    node(392, 447, 210, 72, "Литерал 2")
    node(633, 447, 210, 72, "Литерал 5")
    arrow((681, 222), (756, 222))
    label(720, 535, "В обоих деревьях при x = 12 результат true", 36)
    save("ast")


def optimizer():
    canvas(1210)
    x, result_x, fill = 460, 1075, "white"
    normal, diamond = 77, 102
    entries = [
        (55, 58, 250, "Начало", "terminal"),
        (146, normal, 740, "Проверить лимиты исходного AST", "box"),
        (250, normal, 740, "Задать порядок обхода снизу вверх", "box"),
        (380, diamond, 780, "Есть очередной узел?", "decision"),
        (508, diamond, 780, "Узел бинарный?", "decision"),
        (637, diamond, 780, "Допустима свёртка?", "decision"),
        (766, diamond, 780, "Логика с левым\nлитералом?", "decision"),
        (895, diamond, 780, "Логические операнды\nсовпадают?", "decision"),
        (1015, normal, 740, "Сохранить узел с готовыми потомками", "box"),
    ]
    for y, h, w, value, kind in entries:
        node(x, y, w, h, value, kind=kind, size=32, fill=fill)
    for i, (y, h, _, _, kind) in enumerate(entries[:-1]):
        next_y, next_h, *_ = entries[i + 1]
        arrow((x, y + h / 2), (x, next_y - next_h / 2))
        if kind == "decision":
            answer = "Да" if y in (380, 508) else "Нет"
            label(x + 45, (y + h / 2 + next_y - next_h / 2) / 2, answer, 25)
    for y, value, answer in [(380, "Посчитать итоговые узлы", "Нет"),
                             (508, "Вернуть исходный узел", "Нет"),
                             (637, "Вернуть литерал", "Да"),
                             (766, "Вернуть выбранный операнд", "Да"),
                             (895, "Вернуть левый операнд", "Да")]:
        node(result_x, y, 337, normal, value, size=30, fill=fill)
        arrow((850, y), (result_x - 168, y))
        label(880, y - 22, answer, 24)
    node(result_x, 275, 250, 49, "Конец", kind="terminal", fill=fill, size=29)
    arrow((result_x, 341), (result_x, 300))
    for y in (508, 637, 766, 895):
        arrow((1244, y), (1345, y))
    d.line([(1345, 508), (1345, 1108)], fill=LINE, width=4)
    arrow((x, 1054), (x, 1108))
    arrow((1345, 1108), (26, 1108), (26, 380), (70, 380))
    label(720, 1158, "Обход реализован рекурсивно. Схема показывает переход к очередному узлу.", 31)
    save("optimizer")


def reload():
    canvas(1305)
    x, right, fill = 440, 1105, "white"
    entries = [
        (50, 57, 245, "Начало", "terminal"),
        (132, 69, 700, "Принять JSON-определение", "data"),
        (222, 72, 700, "Войти в очередь изменений", "box"),
        (336, 108, 730, "Удалось подготовить\nпарсер?", "decision"),
        (459, 73, 700, "Подготовить все активные снимки", "procedure"),
        (572, 102, 730, "Все правила\nсовместимы?", "decision"),
        (686, 74, 700, "Записать новую версию транзакцией", "box"),
        (800, 104, 730, "Запись\nподтверждена?", "decision"),
        (914, 72, 700, "Опубликовать грамматику и кэш", "box"),
        (1011, 72, 700, "Вернуть HTTP 200 и новую версию", "data"),
        (1117, 57, 250, "Конец", "terminal"),
    ]
    for y, h, w, value, kind in entries:
        node(x, y, w, h, value, kind=kind, size=32, fill=fill)
    for i, (y, h, _, _, kind) in enumerate(entries[:-1]):
        next_y, next_h, *_ = entries[i + 1]
        arrow((x, y + h / 2), (x, next_y - next_h / 2))
        if kind == "decision":
            label(x + 47, (y + h / 2 + next_y - next_h / 2) / 2, "Да", 25)
    for y, value in [(336, "HTTP 400\nНеверное определение"),
                     (572, "HTTP 409\nСписок несовместимых правил")]:
        node(right, y, 417, 95, value, kind="data", size=31, fill=fill)
        arrow((805, y), (910, y))
        label(849, y - 22, "Нет", 25)
        arrow((right, y + 48), (right, y + 75))
        node(right, y + 98, 206, 45, "Конец", kind="terminal", size=27, fill=fill)
    node(right, 800, 462, 119, "Подтверждён\nотказ записи?", kind="decision", size=30, fill=fill)
    arrow((805, 800), (874, 800))
    label(839, 777, "Нет", 24)
    node(1110, 940, 450, 74, "Сохранить прежний снимок", size=31, fill=fill)
    node(1110, 1035, 506, 77, "Требовать перезапуск\nДальнейшие операции: 503", size=30, fill=fill)
    arrow((right, 859), (right, 903))
    label(1146, 881, "Да", 23)
    arrow((1336, 800), (1410, 800), (1410, 1035), (1363, 1035))
    label(1374, 777, "Нет", 23)
    node(right, 1139, 478, 73, "HTTP 500, завершить запрос", kind="data", size=30, fill=fill)
    arrow((right, 1074), (right, 1103))
    arrow((885, 940), (817, 940), (817, 1139), (881, 1139))
    node(right, 1240, 206, 49, "Конец", kind="terminal", size=27, fill=fill)
    arrow((right, 1176), (right, 1216))
    label(415, 1212, "Синтаксическая ошибка JSON даёт HTTP 400\nдо входа в очередь изменений.", 29)
    save("reload")


def sequence():
    canvas(865)
    xs = (135, 498, 897, 1300)
    for x, value in zip(xs, ("Браузер", "Express API", "Кэш и ядро", "PostgreSQL")):
        node(x, 56, 250, 74, value, size=32)
        for y in range(94, 811, 26):
            d.line([(x, y), (x, y + 15)], fill="#82939e", width=3)
    messages = (
        (0, 1, "POST /api/scripts/:id/execute"),
        (1, 2, "Получить снимок по id"),
        (2, 1, "AST, версии и метрики"),
        (1, 2, "Вычислить по снимку"),
        (2, 1, "Значение или ошибка"),
        (1, 3, "Записать итог с версиями из снимка"),
        (3, 1, "Запись подтверждена"),
        (1, 0, "Ответ с теми же версиями"),
    )
    for i, (a, b, value) in enumerate(messages):
        y = 153 + i * 88
        arrow((xs[a], y), (xs[b], y))
        label((xs[a] + xs[b]) / 2, y - 26, value, 25 if i in (0, 7) else 30)
    label(720, 831, "Подтверждённая запись журнала предшествует ответу", 33)
    save("sequence")


def concurrency():
    canvas(684)
    label(720, 47, "Время и порядок видимости снимков", 39)
    arrow((69, 102), (1374, 102))
    x = 883
    d.line([(x, 102), (x, 648)], fill="#82939e", width=3)
    label(340, 146, "До публикации доступен снимок S1", 31)
    label(1145, 146, "После публикации доступен S2", 31)
    node(247, 235, 395, 98, "Запрос A\nЗахватывает S1", size=31)
    node(1117, 235, 425, 98, "Запрос A возвращает\nрезультат с версиями S1", size=31)
    arrow((445, 235), (904, 235))
    label(665, 205, "Вычисление и запись журнала", 27)
    node(247, 389, 395, 96, "Обновление\nГотовит S2 в очереди", size=31)
    node(656, 389, 306, 96, "Подтверждение\nзаписи БД", size=30)
    node(1117, 389, 425, 96, "S2 опубликован\nв памяти процесса", size=31)
    arrow((445, 389), (503, 389))
    arrow((809, 389), (904, 389))
    node(1117, 548, 425, 98, "Запрос B\nЗахватывает S2", size=31)
    arrow((1117, 438), (1117, 499))
    label(440, 553, "Уже выбранный снимок не заменяется\nво время исполнения запроса", 31)
    save("concurrency")


def database():
    canvas(765)
    node(361, 167, 642, 220,
         "dsl_scripts\nid (PK), title, code\nversion, is_active, created_at", size=35)
    node(1051, 167, 660, 220,
         "grammar_versions\nid (PK), definition, version\nis_active, created_at", size=35)
    arrow((361, 277), (361, 417))
    label(590, 343, "1 к 0..N, FK script_id", 32)
    node(720, 554, 1300, 273,
         "execution_logs\nid (PK), script_id (FK, индекс), script_version, grammar_version\n"
         "input_data, result, execution_time_ms, status\nnodes_before, nodes_after, error_code, error_message",
         size=34)
    label(720, 724, "grammar_version в журнале хранит номер без внешнего ключа", 32)
    save("database")


def measurement():
    canvas(660)
    label(720, 49, "Серверный запрос исполнения", 40)
    values = [("HTTP, проверка\nи выбор снимка", 180),
              ("Вычисление\nпо готовому AST", 520),
              ("Запись\nжурнала", 860),
              ("HTTP-ответ\nклиенту", 1200)]
    for i, (value, x) in enumerate(values):
        node(x, 161, 300, 116, value, size=32, fill="#d6ebef" if i == 1 else SOFT)
        if i:
            arrow((x - 190, 161), (x - 150, 161))
    label(520, 266, "executionTimeMs, мс", 36)
    label(890, 307, "HTTP и запись в БД находятся вне этого интервала", 33)
    d.line([(42, 354), (1398, 354)], fill="#bac7cf", width=2)
    label(720, 406, "Микробенчмарк scripts/bench.ts", 40)
    for x, value in ((260, "Исходный AST\nпакеты вычислений"),
                     (720, "Оптимизированный AST\nпакеты вычислений"),
                     (1180, "Отдельные пакеты\nоптимизации")):
        node(x, 518, 420, 113, value, size=32)
    label(720, 619, "Среднее по пакету, мкс на операцию. Из выборок выводятся p50 и p95.", 31)
    save("measurement")


def render():
    for diagram in (roles, architecture, pipeline, ast, optimizer, reload, sequence,
                    concurrency, database, measurement):
        diagram()


if __name__ == "__main__":
    render()
