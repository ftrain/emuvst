// A small JSON document model for the STELLATE 88 song: parse, edit, write.
// Objects keep their key order, so a song round-trips unchanged.
#pragma once
#include <string>
#include <utility>
#include <vector>

namespace s88 {

class Json {
public:
    enum class Type { Null, Bool, Number, String, Array, Object };
    using Array = std::vector<Json>;
    using Object = std::vector<std::pair<std::string, Json>>;

    Json() = default;
    Json(std::nullptr_t) {}
    Json(bool b) : type_(Type::Bool), num_(b ? 1 : 0) {}
    Json(int n) : type_(Type::Number), num_(n) {}
    Json(double n) : type_(Type::Number), num_(n) {}
    Json(const char* s) : type_(Type::String), str_(s) {}
    Json(std::string s) : type_(Type::String), str_(std::move(s)) {}
    static Json array() { Json j; j.type_ = Type::Array; return j; }
    static Json object() { Json j; j.type_ = Type::Object; return j; }

    Type type() const { return type_; }
    bool isNull() const { return type_ == Type::Null; }
    bool isNumber() const { return type_ == Type::Number || type_ == Type::Bool; }
    bool isString() const { return type_ == Type::String; }
    bool isArray() const { return type_ == Type::Array; }
    bool isObject() const { return type_ == Type::Object; }

    double num(double fallback = 0) const { return isNumber() ? num_ : fallback; }
    int integer(int fallback = 0) const;
    const std::string& str() const { return str_; }
    std::string str(const std::string& fallback) const { return isString() ? str_ : fallback; }

    // arrays
    size_t size() const { return isArray() ? arr_.size() : isObject() ? obj_.size() : 0; }
    const Json& operator[](size_t i) const;
    const Json& operator[](int i) const { return (*this)[size_t(i < 0 ? 0 : i)]; }
    Json& at(size_t i) { return arr_[i]; }
    void push(Json v);
    Array& items() { return arr_; }
    const Array& items() const { return arr_; }

    // objects
    const Json& operator[](const std::string& key) const;
    const Json& operator[](const char* key) const { return (*this)[std::string(key)]; }
    bool has(const std::string& key) const;
    Json& set(const std::string& key, Json v); // adds or replaces, returns the stored value
    Json* find(const std::string& key);
    const Object& members() const { return obj_; }
    Object& members() { return obj_; }

    static Json parse(const std::string& text, bool* ok = nullptr);
    std::string dump() const;

private:
    void write(std::string& out) const;
    Type type_ = Type::Null;
    double num_ = 0;
    std::string str_;
    Array arr_;
    Object obj_;
};

} // namespace s88
