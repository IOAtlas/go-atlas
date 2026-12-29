export const patterns = [
  {
    title: "Strategy",
    summary: "Swap algorithms with a function parameter",
    description:
      "Pass the comparison rule to slices.SortFunc. The caller can switch between ascending and descending order without changing the sorting code.",
    code: `package main

import (
    "cmp"
    "fmt"
    "slices"
)

func main() {
    scores := []int{42, 91, 73}
    descending := func(left, right int) int {
        return cmp.Compare(right, left)
    }
    slices.SortFunc(scores, descending)
    fmt.Println(scores)
}`,
  },
  {
    title: "Adapter",
    summary: "Make a function satisfy an interface",
    description:
      "http.HandlerFunc wraps a function so it implements http.Handler. The test recorder lets you call ServeHTTP without starting a server.",
    code: `package main

import (
    "fmt"
    "net/http"
    "net/http/httptest"
)

func hello(out http.ResponseWriter, req *http.Request) {
    fmt.Fprint(out, "Hello, Go!")
}

func main() {
    var handler http.Handler = http.HandlerFunc(hello)
    response := httptest.NewRecorder()
    handler.ServeHTTP(response, httptest.NewRequest("GET", "/", nil))
    fmt.Println(response.Body.String())
}`,
  },
  {
    title: "Decorator",
    summary: "Wrap a handler with request logging",
    description:
      "Accept a handler and return another handler with the same interface. Each wrapper can add behavior before or after the original request.",
    code: `package main

import (
    "fmt"
    "net/http"
    "net/http/httptest"
)

func logged(next http.Handler) http.Handler {
    return http.HandlerFunc(func(out http.ResponseWriter, req *http.Request) {
        fmt.Println(req.Method, req.URL.Path)
        next.ServeHTTP(out, req)
    })
}

func main() {
    handler := logged(http.NotFoundHandler())
    response := httptest.NewRecorder()
    handler.ServeHTTP(response, httptest.NewRequest("GET", "/missing", nil))
    fmt.Println(response.Code)
}`,
  },
  {
    title: "Functional Options",
    summary: "Configure a client with optional settings",
    description:
      "Start with a useful default and apply each option in order. New settings can be added without changing existing calls to newClient.",
    code: `package main

import (
    "fmt"
    "net/http"
    "time"
)

type Option func(*http.Client)

func withTimeout(timeout time.Duration) Option {
    return func(client *http.Client) {
        client.Timeout = timeout
    }
}

func newClient(options ...Option) *http.Client {
    client := &http.Client{Timeout: 10 * time.Second}
    for _, apply := range options {
        apply(client)
    }
    return client
}

func main() {
    fmt.Println(newClient(withTimeout(3 * time.Second)).Timeout)
}`,
  },
];

export const recipes = [
  {
    title: "JSON API",
    summary: "Serve a JSON response over HTTP",
    description:
      "Set the content type before writing the body. Use a response recorder to inspect the result locally.",
    code: `package main

import (
    "encoding/json"
    "fmt"
    "net/http"
    "net/http/httptest"
)

func health(out http.ResponseWriter, req *http.Request) {
    out.Header().Set("Content-Type", "application/json")
    if err := json.NewEncoder(out).Encode(map[string]bool{"ok": true}); err != nil {
        fmt.Println(err)
    }
}

func main() {
    response := httptest.NewRecorder()
    health(response, httptest.NewRequest("GET", "/health", nil))
    fmt.Print(response.Body.String())
}`,
  },
  {
    title: "Worker Pool",
    summary: "Limit concurrent jobs with channels",
    description:
      "Two workers share a queue. Closing the channel lets both workers finish once the queued jobs are done. Output order may vary.",
    code: `package main

import (
    "fmt"
    "sync"
)

func main() {
    jobs := make(chan int)
    var workers sync.WaitGroup
    for range 2 {
        workers.Add(1)
        go func() {
            defer workers.Done()
            for job := range jobs {
                fmt.Println(job * job)
            }
        }()
    }
    for job := range 5 {
        jobs <- job
    }
    close(jobs)
    workers.Wait()
}`,
  },
  {
    title: "Timeouts",
    summary: "Cancel slow work with context",
    description:
      "Select between a simulated slow operation and the context deadline. Call cancel to release resources even when work finishes early.",
    code: `package main

import (
    "context"
    "fmt"
    "time"
)

func main() {
    ctx, cancel := context.WithTimeout(context.Background(), 50*time.Millisecond)
    defer cancel()

    select {
    case <-time.After(time.Second):
        fmt.Println("finished")
    case <-ctx.Done():
        fmt.Println(ctx.Err())
    }
}`,
  },
  {
    title: "CSV Import",
    summary: "Read records one row at a time",
    description:
      "Read from an io.Reader without loading all the rows into a slice. Treat the end of the file separately from a malformed record.",
    code: `package main

import (
    "encoding/csv"
    "fmt"
    "io"
    "log"
    "strings"
)

func main() {
    input := strings.NewReader("Paris,FR\\nTokyo,JP\\n")
    reader := csv.NewReader(input)
    for {
        row, err := reader.Read()
        if err == io.EOF {
            break
        }
        if err != nil {
            log.Fatal(err)
        }
        fmt.Println(row)
    }
}`,
  },
];
