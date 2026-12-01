package main

import (
	"fmt"

	"example.com/demo/internal/util"
)

func main() {
	if len(fmt.Sprint(1)) > 0 && util.Double(2) > 1 {
		fmt.Println("hello")
	}
}
