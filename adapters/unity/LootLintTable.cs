using UnityEngine;

[CreateAssetMenu(menuName = "LootLint/Weighted table")]
public sealed class LootLintTable : ScriptableObject
{
    public string tableId;
    [System.Serializable]
    public sealed class Entry
    {
        public string item;
        public float weight = 1;
        public int count = 1;
        public bool hasSell;
        public float sell;
    }
    public Entry[] entries = new Entry[0];
}
