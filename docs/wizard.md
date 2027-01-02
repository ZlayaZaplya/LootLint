# Import wizard

Open docs/audit.html locally and select **Import wizard**. Use one row per loot entry. Export your spreadsheet as UTF-8 CSV or TSV, or provide a JSON array of flat objects. Up to 5 MB, 50,000 rows and 150 named columns per file. For nested tables, processes, recipes and policies use the [project format](workspace.md).

1. Choose the current file. Add a previous file for comparison. Both must contain the same mapped column names. The order may differ. Change the delimiter if detection fails.
2. Check the suggestions and ignored columns. Choose a stable item ID, a table identifier if the file contains several pools, and a weight or chance. A single draw uses relative positive weights. Independent rolls use chances from 0 to 1 or percentages from 0 to 100. A 25% independent roll is different from a weight of 25. Do not mix roll types in one sheet. Rows are separate entries, including repeated IDs. A missing quantity column means one unit. Mapped quantities must be positive integers.
3. Check both previews and totals. Save the mapping to reuse the same column names and roll type. The profile contains no row data. Apply to replace both snapshots and clear the policy editor. A single file clears the baseline. Check the **Tables** view or compare **Changes**. To run offline from a terminal, download the converted snapshots and run `node audit.cjs after.json before.json` in the source directory.

Prices apply globally per item in each snapshot. A blank price is unknown unless another row provides it. Zero is a real price. Use a decimal point or comma without digit grouping. Keep large identifiers as strings in JSON. CSV row references count nonempty records including the header. Export one supported sheet at a time. A parsed file does not guarantee the game's roll mechanics match this model.

## RU

В docs/audit.html выберите RU и «Мастер импорта». Экспортируйте лист как CSV или TSV в UTF-8 либо массив плоских объектов JSON. На файл допустимы 5 МБ, 50 000 строк и 150 колонок. Одна строка соответствует одной записи, повторы сохраняются.

1. Выберите текущий файл. Для сравнения добавьте предыдущий с теми же названиями назначенных колонок. Порядок не важен. Разделитель можно указать вручную.
2. Проверьте ID предмета, ID таблицы и вес или шанс. Без ID таблицы строки образуют одну группу. Для одного выбора задайте положительные веса. Для независимых бросков выберите доли от 0 до 1 или проценты от 0 до 100. Не смешивайте механики в одном листе. Без колонки количества выдаётся одна единица, иначе укажите целые значения от 1.
3. Проверьте пропущенные колонки и первые пять строк каждого файла. Сохраните профиль для следующей проверки. В нём только названия колонок, механика и версия профиля. Запуск заменит оба снимка и очистит редактор правил. С одним файлом откройте «Таблицы», с двумя — «Изменения». Для CLI скачайте оба JSON и выполните `node audit.cjs after.json before.json` из каталога исходников.

Цена общая для предмета в одном снимке. Пустая ячейка означает неизвестную цену, если она не задана в другой строке. Ноль считается известной ценой. Дробная часть через точку или запятую, без разделителей тысяч. Длинные ID в JSON храните как строки. Номера строк CSV считаются по непустым записям с заголовком. Для рецептов, вложенных таблиц, процессов и правил используйте [папку проекта](workspace.md).

### 1.8.2

**Weights · 0 disables a row** is opt-in. It keeps catalog data and drops zero-weight entries from the roll. A table must still have a positive entry. Missing and negative weights are invalid. Only use this mode when zero explicitly means inactive. The original weight mode still rejects zero.

**Веса · 0 отключает строку** сохраняет предмет в каталоге и исключает запись из розыгрыша. В каждой таблице должен быть хотя бы один положительный вес. Пустые и отрицательные веса остаются ошибками. Обычный режим по-прежнему отклоняет нулевой вес.
