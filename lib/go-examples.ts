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

export type ExampleTopic = (typeof recipes)[number];
