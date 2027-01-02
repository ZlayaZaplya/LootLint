using UnityEngine;
using UnityEditor;
using System.IO;
using System.Globalization;
using System.Text;
using System.Collections.Generic;

public static class LootLintExport
{
    static string Quote(string id)
    {
        if (string.IsNullOrWhiteSpace(id) || id.Trim() != id)
            throw new InvalidDataException("Specify stable nonempty identifiers without padding.");
        return "\"" + id.Replace("\"", "\"\"") + "\"";
    }

    static string Number(float value)
    {
        if (float.IsNaN(value) || float.IsInfinity(value) || value < 0)
            throw new InvalidDataException("Use finite non-negative values.");
        return value.ToString("R", CultureInfo.InvariantCulture);
    }

    [MenuItem("Tools/LootLint/Export selected tables")]
    static void Export()
    {
        var csv = new StringBuilder("table,item,weight,count,sell\n");
        var seen = new HashSet<string>();
        foreach (var table in Selection.GetFiltered<LootLintTable>(SelectionMode.Assets))
        {
            if (!seen.Add(table.tableId) || table.entries == null || table.entries.Length == 0)
                throw new InvalidDataException("Empty or duplicate table " + table.tableId);
            foreach (var row in table.entries)
            {
                if (row == null || row.count < 1 || row.weight <= 0)
                    throw new InvalidDataException("Invalid entry in " + table.tableId);
                csv.AppendLine(string.Join(",", Quote(table.tableId), Quote(row.item),
                    Number(row.weight), row.count.ToString(CultureInfo.InvariantCulture),
                    row.hasSell ? Number(row.sell) : ""));
            }
        }
        if (seen.Count == 0) { Debug.LogWarning("Select LootLintTable assets first."); return; }
        string path = EditorUtility.SaveFilePanel("Export LootLint", "", "drops", "csv");
        if (path.Length != 0) File.WriteAllText(path, csv.ToString(), new UTF8Encoding(false));
    }
}
