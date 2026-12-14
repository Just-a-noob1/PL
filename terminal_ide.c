/* terminal_ide.c - a simple terminal IDE for Tagbis (tide.exe).
   It does not compile anything. It runs tagbis.exe -ide and shows what it prints. */
#include <stdio.h>
#include <stdlib.h>
#include <string.h>
#include <ctype.h>

/* a list of texts that can grow */
typedef struct {
    char **text;
    int count;
} List;

static char *program = "input.tbs";   /* the file we are working on */
static List source;                   /* the lines of the program */
static List output;                   /* the lines printed by tagbis.exe */
static List cells;                    /* the cells of the table, headers first */

/* adds a text to a list */
static void add(List *list, const char *text) {

    list->text = realloc(list->text, (list->count + 1) * sizeof(char *));
    list->text[list->count] = strdup(text);
    list->count++;
}

/* empties a list */
static void clear(List *list) {

    for (int i = 0; i < list->count; i++)
        free(list->text[i]);
    list->count = 0;
}

/* reads one line; returns NULL when there are no more lines */
static char *read_line(FILE *file) {

    int size = 128, length = 0, c;
    char *line = malloc(size);

    while ((c = getc(file)) != EOF && c != '\n') {
        if (length + 1 == size) {
            size = size * 2;
            line = realloc(line, size);
        }
        line[length] = c;
        length++;
    }
    line[length] = '\0';

    if (c == EOF && length == 0) {
        free(line);
        return NULL;
    }
    return line;
}

/* reads all the lines of a file into a list */
static void read_lines(List *list, FILE *file) {

    char *line;

    clear(list);
    while ((line = read_line(file)) != NULL) {
        add(list, line);
        free(line);
    }
}

/* removes the spaces and tabs at the start and end of a text */
static char *trim(char *text) {

    while (*text == ' ' || *text == '\t')
        text++;

    int length = strlen(text);
    while (length > 0 && (text[length - 1] == ' ' || text[length - 1] == '\t'))
        length--;
    text[length] = '\0';

    return text;
}

/* asks a question and returns the answer, without quotes because copied paths have them */
static char *ask(const char *question) {

    printf("%s", question);
    char *answer = read_line(stdin);
    if (answer == NULL)
        return "";

    int length = 0;
    for (int i = 0; answer[i] != '\0'; i++) {
        if (answer[i] != '"') {
            answer[length] = answer[i];
            length++;
        }
    }
    answer[length] = '\0';

    return trim(answer);
}

/* reads the program and runs tagbis.exe on it; every view calls this first */
static int run_tagbis(void) {

    FILE *file = fopen(program, "r");
    if (file == NULL) {
        printf("Cannot open %s\n", program);
        return 0;
    }
    read_lines(&source, file);
    fclose(file);

    /* skip the 3 hidden bytes (BOM) that some editors add */
    if (source.count > 0 && strncmp(source.text[0], "\xEF\xBB\xBF", 3) == 0)
        memmove(source.text[0], source.text[0] + 3, strlen(source.text[0]) - 2);

    char *command = malloc(strlen(program) + 30);
    sprintf(command, ".\\tagbis.exe -ide \"%s\"", program);
    file = popen(command, "r");   /* run tagbis.exe and read what it prints */
    free(command);
    if (file == NULL) {
        printf("Cannot run tagbis.exe\n");
        return 0;
    }
    read_lines(&output, file);
    pclose(file);

    return 1;
}

/* if the line is this kind (like TOKEN), cuts it at the tabs and returns 1.
   The last field is not cut, because a text can have a tab inside. */
static int split(char *line, const char *kind, int count, char *fields[]) {

    int length = strlen(kind);
    if (strncmp(line, kind, length) != 0 || line[length] != '\t')
        return 0;

    fields[0] = line;
    for (int i = 1; i < count; i++) {
        char *tab = strchr(fields[i - 1], '\t');
        if (tab == NULL)
            return 0;
        *tab = '\0';
        fields[i] = tab + 1;
    }
    return 1;
}

/* adds a cell; a tab becomes a space so the columns stay straight */
static void add_cell(const char *text) {

    add(&cells, text);
    for (char *c = cells.text[cells.count - 1]; *c != '\0'; c++)
        if (*c == '\t') *c = ' ';
}

/* adds more text to the last cell */
static void add_to_last_cell(const char *more) {

    char **cell = &cells.text[cells.count - 1];
    *cell = realloc(*cell, strlen(*cell) + strlen(more) + 1);
    strcat(*cell, more);
}

/* adds a source line as a cell */
static void add_source_cell(int line) {

    if (line >= 1 && line <= source.count)
        add_cell(trim(source.text[line - 1]));
    else
        add_cell("");
}

/* prints the table; each column is as wide as its longest cell */
static void print_table(int columns) {

    int width[6];

    for (int c = 0; c < columns; c++) {
        width[c] = 0;
        for (int i = c; i < cells.count; i = i + columns)
            if ((int)strlen(cells.text[i]) > width[c]) width[c] = strlen(cells.text[i]);
    }

    for (int i = 0; i < cells.count; i++) {
        int c = i % columns;
        if (c < columns - 1)
            printf("%-*s  ", width[c], cells.text[i]);
        else
            printf("%s\n", cells.text[i]);

        if (i == columns - 1) {   /* dashes under the headers */
            for (c = 0; c < columns; c++) {
                for (int k = 0; k < width[c]; k++) printf("-");
                if (c < columns - 1) printf("  ");
            }
            printf("\n");
        }
    }
    if (cells.count == columns)
        printf("(nothing to show)\n");

    clear(&cells);
}

/* r: shows the code, then the output and errors */
static void show_run(void) {

    char *f[4];
    int shown = 0;

    if (run_tagbis() == 0) return;

    printf("CODE\n");
    for (int i = 0; i < source.count; i++)
        printf("%3d | %s\n", i + 1, source.text[i]);

    printf("\nOUTPUT\n");
    for (int i = 0; i < output.count; i++) {
        if (split(output.text[i], "OUT", 2, f)) {
            printf("%s\n", f[1]);
            shown++;
        }
        if (split(output.text[i], "ERROR", 4, f)) {   /* f[2] is the phase, we do not show it */
            printf("LINE %s: Sayop (%s)\n", f[1], f[3]);
            shown++;
        }
    }
    if (shown == 0)
        printf("No output.\n");
}

/* only these tokens show their text */
static int shows_text(const char *type) {

    return strcmp(type, "ID") == 0 || strcmp(type, "NUM") == 0 || strcmp(type, "STRING") == 0
        || strcmp(type, "CHAR_LIT") == 0 || strcmp(type, "BAD") == 0;
}

/* t: shows the tokens of each line */
static void show_tokens(void) {

    char *f[4];
    int last_line = 0;

    if (run_tagbis() == 0) return;

    add_cell("Line"); add_cell("Source"); add_cell("Tokens");
    for (int i = 0; i < output.count; i++) {
        if (split(output.text[i], "TOKEN", 4, f) == 0) continue;

        if (atoi(f[1]) != last_line) {   /* new line, so start a new row */
            last_line = atoi(f[1]);
            add_cell(f[1]);
            add_source_cell(last_line);
            add_cell(f[2]);
        } else {
            add_to_last_cell("  ");
            add_to_last_cell(f[2]);
        }
        if (shows_text(f[2])) {
            add_to_last_cell("(");
            add_to_last_cell(f[3]);
            add_to_last_cell(")");
        }
    }
    print_table(3);
}

/* b: shows each instruction with its bits and hex code */
static void show_binary(void) {

    char *f[6];
    int last_line = 0;

    if (run_tagbis() == 0) return;

    add_cell("Instruction"); add_cell("Type"); add_cell("Source"); add_cell("Binary fields"); add_cell("Hex");
    for (int i = 0; i < output.count; i++) {
        if (split(output.text[i], "INS", 6, f) == 0) continue;

        add_cell(f[5]);
        add_cell(f[3]);
        if (atoi(f[1]) != last_line)   /* show the source only once per line */
            add_source_cell(atoi(f[1]));
        else
            add_cell("");
        last_line = atoi(f[1]);
        add_cell(f[4]);
        add_cell(f[2]);
    }
    print_table(5);
    printf("\nI type: opcode rs rt immediate\nR type: opcode rs rt rd shamt funct\n");
}

/* s and w: prints output.s on the screen or to a file */
static void print_output_s(FILE *file) {

    char *f[2];

    for (int i = 0; i < output.count; i++)
        if (split(output.text[i], "ASM", 2, f))
            fprintf(file, "%s\n", f[1]);
}

/* m: shows the variables in memory */
static void show_memory(void) {

    char *f[7], value[30];

    if (run_tagbis() == 0) return;

    add_cell("Name"); add_cell("Type"); add_cell("Value"); add_cell("Register"); add_cell("Address");
    add_cell("Bytes in memory (little-endian)");
    for (int i = 0; i < output.count; i++) {
        if (split(output.text[i], "VAR", 7, f) == 0) continue;

        add_cell(f[1]);
        add_cell(f[2]);
        if (strcmp(f[2], "character") == 0) {   /* show it like 'A' (code 65) */
            sprintf(value, "'%c' (code %s)", atoi(f[3]), f[3]);
            add_cell(value);
        } else {
            add_cell(f[3]);
        }
        add_cell(f[6]);
        add_cell(f[4]);
        add_cell(f[5]);
    }
    print_table(6);
}

/* w: saves output.s in the same folder as the program */
static void save_output_s(void) {

    if (run_tagbis() == 0) return;

    /* same folder as the program, but the file name is output.s */
    char *path = malloc(strlen(program) + 10);
    int name_start = 0;
    strcpy(path, program);
    for (int i = 0; path[i] != '\0'; i++)
        if (path[i] == '\\' || path[i] == '/') name_start = i + 1;
    strcpy(path + name_start, "output.s");

    FILE *file = fopen(path, "w");
    if (file == NULL) {
        printf("Cannot save %s\n", path);
    } else {
        print_output_s(file);
        fclose(file);
        printf("Saved %s\n", path);
    }
    free(path);
}

/* o: opens another file; if it fails, keep the current one */
static void open_program(void) {

    char *name = ask("File to open: ");
    if (name[0] == '\0') return;

    FILE *file = fopen(name, "r");
    if (file == NULL) {
        printf("Cannot open %s\n", name);
        return;
    }
    fclose(file);
    program = name;
    printf("Opened %s\n", program);
}

/* n: type a new program until tapos, and save it */
static void new_program(void) {

    char *name = ask("Name of the new file (like hello.tbs): ");
    if (name[0] == '\0') return;

    FILE *file = fopen(name, "r");
    if (file != NULL) {   /* ask first before replacing a file */
        fclose(file);
        printf("%s already exists. ", name);
        if (tolower(ask("Replace it? (y/n): ")[0]) != 'y') return;
    }

    file = fopen(name, "w");
    if (file == NULL) {
        printf("Cannot save %s\n", name);
        return;
    }

    printf("Type the program. It is saved after the line tapos.\n");
    for (int number = 1; ; number++) {
        printf("%3d | ", number);
        char *line = read_line(stdin);
        if (line == NULL) break;
        fprintf(file, "%s\n", line);
        if (strcmp(trim(line), "tapos") == 0) break;
    }
    fclose(file);
    program = name;
    printf("Saved %s\n", program);
}

/* e: opens Notepad and waits until it is closed */
static void edit_program(void) {

    char *command = malloc(strlen(program) + 40);

    printf("Save and close Notepad to come back.\n");
    fflush(stdout);
    sprintf(command, "start /wait notepad \"%s\"", program);
    system(command);
    free(command);
}

static void print_menu(void) {

    printf("\n--------------------------------------------------------------\n");
    printf("Tagbis terminal IDE    program: %s\n", program);
    printf("  o  open a .tbs file    r  run             m  memory\n");
    printf("  n  new program         t  tokens          w  save output.s\n");
    printf("  e  edit in Notepad     b  binary / hex    q  quit\n");
    printf("                         s  output.s\n");
}

/* shows the menu and the chosen view, until q */
int main(int argc, char *argv[]) {

    if (argc > 1)
        program = argv[1];

    FILE *file = fopen("tagbis.exe", "rb");
    if (file == NULL) {
        printf("Cannot find tagbis.exe. Run build.bat, then start tide.exe in the same folder.\n");
        return 1;
    }
    fclose(file);

    system("cls");
    while (1) {
        print_menu();
        char *choice = ask("Choice: ");
        if (choice[0] == '\0' && feof(stdin)) return 0;   /* no more input */

        fflush(stdout);
        system("cls");
        switch (tolower(choice[0])) {
        case 'o': open_program(); break;
        case 'n': new_program();  break;
        case 'e': edit_program(); break;
        case 'r': show_run();     break;
        case 't': show_tokens();  break;
        case 'b': show_binary();  break;
        case 's': if (run_tagbis()) print_output_s(stdout); break;
        case 'm': show_memory();  break;
        case 'w': save_output_s(); break;
        case 'q': return 0;
        default:  printf("Type one letter from the menu, then Enter.\n");
        }
    }
}
