# LootLint для Windows

[English](README.md) · [Форматы данных и коды ошибок](docs/reference.md)

LootLint проверяет, существуют ли предметы, которые игра выдаёт в награду. Для JSON достаточно Python 3.10 или новее. Данные остаются на компьютере.

## Запуск двойным щелчком

1. [Скачай ZIP](https://github.com/ZlayaZaplya/LootLint/archive/refs/heads/main.zip) и распакуй его.
2. Открой папку с файлом `DEMO.cmd` и дважды щёлкни по нему. Если Windows не находит Python, [установи Python](https://www.python.org/downloads/windows/) и повтори запуск.
3. В первой проверке программа покажет пять ошибок. Во второй появится `OK`. Демо по очереди проверяет два набора данных и не изменяет файлы.

## Откуда взялись пять ошибок

В [каталоге с ошибками](examples/broken/items.json) гаечному ключу по ошибке присвоили идентификатор радиоприёмника. В результате `radio` встречается дважды, а награда `wrench` ссылается на отсутствующий предмет. Ещё три ошибки связаны с отрицательной ценой, нулевым весом и отрицательным количеством.

Сравни [исходные награды](examples/broken/tables.json) с [исправленными](examples/good/tables.json). Вес определяет относительную вероятность выпадения, а количество показывает, сколько единиц предмета получит игрок.

## Как проверить свои файлы

Открой PowerShell в папке проекта. Сначала попробуй пример с одной ошибкой.

```powershell
py lootlint.py examples/renamed-items.json examples/good/tables.json
```

Путь `tables[0].entries[1].item` указывает на поле предмета во второй награде первой таблицы. Нумерация начинается с нуля. В этом примере в каталоге вместо ключа указан молоток. Проверь исправленный каталог.

```powershell
py lootlint.py examples/good/items.json examples/good/tables.json
```

Создай папку `data` рядом с программой и помести туда свой каталог `items.json` и таблицы `tables.json`. За образец возьми [каталог](examples/good/items.json) и [таблицы](examples/good/tables.json). Для отчёта в формате JSON выполни команду

```powershell
py lootlint.py data/items.json data/tables.json --json
```

Для поддержки YAML установи дополнительную зависимость и запусти пример

```powershell
py -m pip install ".[yaml]"
py lootlint.py examples/good/items.json examples/good/tables.yaml
```
