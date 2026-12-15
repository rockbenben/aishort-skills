using System;
using System.IO;
using System.Text.Json;

// Keep one instance per settings file. Serialize writes on the owning thread.
public sealed class SettingsFile<T>(string path) where T : class, new()
{
    private bool writable;
    public T Load()
    {
        writable = false;
        T value;
        try
        {
            value = JsonSerializer.Deserialize<T>(File.ReadAllBytes(path))
                ?? throw new JsonException("Null settings");
        }
        catch (FileNotFoundException) { value = new T(); }
        writable = true;
        return value;
    }

    public void Save(T value)
    {
        if (!writable) throw new InvalidOperationException("Load or repair settings before saving");
        ArgumentNullException.ThrowIfNull(value);
        var temp = path + "." + Guid.NewGuid().ToString("N") + ".tmp";
        try
        {
            File.WriteAllBytes(temp, JsonSerializer.SerializeToUtf8Bytes(value));
            File.Move(temp, path, overwrite: true);
        }
        finally { File.Delete(temp); }
    }
}
