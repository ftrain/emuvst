// The ISD-88 rev B's anti-aliasing: the antiderivative table (Antialias.h has the rest).
#include "Antialias.h"

namespace s88 {
namespace isd {

LogCoshTable::LogCoshTable() {
    for (int i = 0; i < N + 2; ++i) {
        const double x = double(i) / double(scale);
        // log cosh x = x - log 2 + log1p(exp(-2x)), exact to the last digit at every x
        F[i] = float(x - 0.6931471805599453 + std::log1p(std::exp(-2 * x)));
        T[i] = float(std::tanh(x));
    }
}
const LogCoshTable logCoshTable;

} // namespace isd
} // namespace s88
