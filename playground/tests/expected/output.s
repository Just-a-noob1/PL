.data
        a: .word64 0
        b: .word64 0
        c: .word64 0
        d: .word64 0
        sum: .word64 0
        product: .word64 0
        difference: .word64 0
        quotient: .word64 0
        result: .word64 0
        str_1: .asciiz "bussin"

.code
        DADDIU R1, R0, #15
        SD R1, a(R0)
        DADDIU R2, R0, #3
        SD R2, b(R0)
        DADDIU R3, R0, #4
        SD R3, c(R0)
        DADDIU R4, R0, #2
        SD R4, d(R0)
        DADDU R5, R1, R2
        SD R5, sum(R0)
        DMUL R6, R5, R3
        SD R6, product(R0)
        DSUBU R7, R6, R4
        SD R7, difference(R0)
        DDIV R8, R7, R2
        SD R8, quotient(R0)
        DMUL R9, R1, R4
        DADDU R10, R8, R9
        SD R10, result(R0)
        LD R10, result(R0)
        LD R11, str_1(R0)
