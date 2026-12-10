; Tagbis -> MIPS64, generated for EduMIPS64
.data
x: .space 8          ; address 0
y: .space 8          ; address 8

.code
; LINE 2: himo x = 10
    daddiu r1, r0, 10
    sd r1, x(r0)
; LINE 3: himo y = (x + 5) * 2
    ld r1, x(r0)
    daddiu r2, r0, 5
    daddu r1, r1, r2
    daddiu r2, r0, 2
    dmult r1, r2
    mflo r1
    sd r1, y(r0)
; end of program
    syscall 0
